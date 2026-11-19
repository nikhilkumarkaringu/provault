/**
 * ProVault Firestore Security Rules Executable Test Suite
 *
 * Run against the Firestore Emulator:
 *   npm run test:rules
 * (or with an already-running emulator: npx tsx --test firestore.rules.test.ts)
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { after, before, beforeEach, describe, it } from "node:test";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import firebase from "firebase/compat/app";
import "firebase/compat/firestore";

const PROJECT_ID = "demo-provault-security-test";
const RULES_PATH = path.resolve(process.cwd(), "firestore.rules");
const serverTimestamp = () => firebase.firestore.FieldValue.serverTimestamp();
const makeTimestamp = (ms: number) => firebase.firestore.Timestamp.fromMillis(ms);

function validUserProfile(uid: string, overrides: Record<string, unknown> = {}) {
  return {
    uid,
    email: `${uid}@example.com`,
    username: uid,
    fullName: "Test User",
    gender: "Others",
    collegeName: "State University",
    branch: "Computer Science",
    yearSemester: "4th Year",
    dob: "2002-01-15",
    linkedInUrl: "https://linkedin.com/in/test",
    githubUrl: "https://github.com/test",
    skills: ["TypeScript", "React"],
    photoURL: "",
    bannerURL: "",
    isProfileCompleted: true,
    storageUsedBytes: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...overrides,
  };
}

function validVaultFileDoc(uid: string, overrides: Record<string, unknown> = {}) {
  return {
    ownerId: uid,
    userId: uid,
    name: "notes.pdf",
    category: "documents",
    categoryId: "documents",
    extension: ".pdf",
    sizeBytes: 1024,
    sizeFormatted: "1.0 KB",
    mimeType: "application/pdf",
    folderId: "",
    storageProvider: "cloudinary",
    cloudinaryResourceType: "raw",
    cloudinaryVersion: 1,
    storagePath: `provault/users/${uid}/files/sample_notes_pdf`,
    downloadUrl: "https://res.cloudinary.com/demo/raw/upload/notes.pdf",
    content: "",
    chunkCount: 0,
    status: "active",
    isDeleted: false,
    deletedAt: null,
    purgeAt: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...overrides,
  };
}

let testEnv: RulesTestEnvironment;

describe("ProVault Firestore Security Rules", () => {
  before(async () => {
    const rules = fs.readFileSync(RULES_PATH, "utf8");
    const hasEmulatorEnv =
      Boolean(process.env.FIRESTORE_EMULATOR_HOST) ||
      Boolean(process.env.FIREBASE_EMULATOR_HUB);

    testEnv = await initializeTestEnvironment({
      projectId: PROJECT_ID,
      firestore: hasEmulatorEnv
        ? { rules }
        : { host: "127.0.0.1", port: 8080, rules },
    });
  });

  after(async () => {
    if (testEnv) {
      await testEnv.cleanup();
    }
  });

  beforeEach(async () => {
    await testEnv.clearFirestore();
  });

  async function seedUserAndFile(uid = "user_1", fileId = "file_1") {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await db.doc(`users/${uid}`).set(validUserProfile(uid));
      await db.doc(`users/${uid}/files/${fileId}`).set(validVaultFileDoc(uid));
      await db.doc(`files/${fileId}`).set(validVaultFileDoc(uid));
      await db.doc(`users/${uid}/folders/folder_1`).set({
        userId: uid,
        name: "Projects",
        colorHex: "#2563EB",
        allowedFormats: [".py", ".pdf"],
        createdAt: makeTimestamp(Date.now() - 10_000),
        updatedAt: makeTimestamp(Date.now() - 10_000),
      });
    });
  }

  describe("1. Unauthenticated Access Denied", () => {
    it("denies unauthenticated reads and writes across users and files", async () => {
      await seedUserAndFile("user_victim", "file_1");
      const anonDb = testEnv.unauthenticatedContext().firestore();

      await assertFails(anonDb.doc("users/user_victim").get());
      await assertFails(anonDb.doc("users/user_victim").set(validUserProfile("user_victim")));
      await assertFails(anonDb.doc("users/user_victim/files/file_1").get());
      await assertFails(
        anonDb.doc("users/user_victim/files/file_unauth").set(validVaultFileDoc("user_victim")),
      );
      await assertFails(anonDb.doc("files/file_1").get());
      await assertFails(anonDb.doc("files/file_unauth").set(validVaultFileDoc("user_victim")));
    });
  });

  describe("2. Cross-User Isolation Denied", () => {
    it("denies reading, creating, updating, or deleting another user's profile or files", async () => {
      await seedUserAndFile("user_victim", "file_1");
      const attackerDb = testEnv
        .authenticatedContext("user_attacker", { email: "attacker@example.com" })
        .firestore();

      await assertFails(attackerDb.doc("users/user_victim").get());
      await assertFails(attackerDb.doc("users/user_victim").update({ fullName: "Hacked" }));
      await assertFails(attackerDb.doc("users/user_victim/files/file_1").get());
      await assertFails(
        attackerDb.doc("users/user_victim/files/file_forged").set(validVaultFileDoc("user_attacker")),
      );
      await assertFails(attackerDb.doc("files/file_1").get());
      await assertFails(
        attackerDb.doc("files/file_spoof").set(validVaultFileDoc("user_victim")),
      );
      await assertFails(attackerDb.doc("files/file_1").delete());
    });
  });

  describe("3. OwnerId Requirement on File Creation", () => {
    it("rejects creating files without ownerId or with mismatched ownerId", async () => {
      const userDb = testEnv
        .authenticatedContext("user_1", { email: "user_1@example.com" })
        .firestore();

      const missingOwnerDoc = { ...validVaultFileDoc("user_1") };
      delete (missingOwnerDoc as Record<string, unknown>).ownerId;

      await assertFails(userDb.doc("users/user_1/files/no_owner").set(missingOwnerDoc));
      await assertFails(userDb.doc("files/no_owner").set(missingOwnerDoc));
      await assertFails(
        userDb.doc("files/wrong_owner").set(validVaultFileDoc("user_2")),
      );
    });
  });

  describe("4. Authenticated Owner Uploads (PDF, GitHub Links, Profile & Legacy Migration)", () => {
    it("allows authenticated user to upload .pdf to Document Files and import GitHub link", async () => {
      const user1Db = testEnv
        .authenticatedContext("user_1", { email: "user_1@example.com" })
        .firestore();

      // User profile read/write
      await assertSucceeds(user1Db.doc("users/user_1").set(validUserProfile("user_1")));
      await assertSucceeds(user1Db.doc("users/user_1").get());

      // Upload .pdf in Document Files (subcollection)
      await assertSucceeds(
        user1Db.doc("users/user_1/files/doc_pdf_1").set(
          validVaultFileDoc("user_1", {
            name: "semester-notes.pdf",
            category: "documents",
            categoryId: "documents",
            extension: ".pdf",
          }),
        ),
      );

      // Upload .pdf in top-level /files collection
      await assertSucceeds(
        user1Db.doc("files/root_pdf_1").set(
          validVaultFileDoc("user_1", {
            name: "syllabus.pdf",
            category: "documents",
            categoryId: "documents",
            extension: ".pdf",
          }),
        ),
      );

      // GitHub URL import into users/{uid}/files
      await assertSucceeds(
        user1Db.doc("users/user_1/files/gh_link_1").set(
          validVaultFileDoc("user_1", {
            name: "provault-repo",
            category: "links",
            categoryId: "links",
            extension: "Link",
            storageProvider: "github-link",
            downloadUrl: "https://github.com/student/provault",
          }),
        ),
      );

      // Read, update, and delete own files
      await assertSucceeds(user1Db.doc("users/user_1/files/doc_pdf_1").get());
      await assertSucceeds(
        user1Db.doc("users/user_1/files/doc_pdf_1").update({ name: "updated-notes.pdf" }),
      );
      await assertSucceeds(user1Db.doc("users/user_1/files/doc_pdf_1").delete());
    });

    it("allows reading and migrating legacy files that only had userId", async () => {
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        const legacyDoc = { ...validVaultFileDoc("user_1") };
        delete (legacyDoc as Record<string, unknown>).ownerId;
        delete (legacyDoc as Record<string, unknown>).categoryId;
        await ctx.firestore().doc("users/user_1/files/legacy_1").set(legacyDoc);
      });

      const user1Db = testEnv
        .authenticatedContext("user_1", { email: "user_1@example.com" })
        .firestore();

      await assertSucceeds(user1Db.doc("users/user_1/files/legacy_1").get());
      await assertSucceeds(
        user1Db.doc("users/user_1/files/legacy_1").update({
          ownerId: "user_1",
          categoryId: "documents",
        }),
      );
    });
  });
});
