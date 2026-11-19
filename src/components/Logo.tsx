import React, { useState } from "react";
import { Link } from "react-router-dom";

export default function Logo({
  href = "/",
  size = "md",
}: {
  href?: string;
  size?: "md" | "lg";
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const isLarge = size === "lg";

  return (
    <Link
      to={href}
      aria-label="ProVault Home"
      className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded-lg"
    >
      {!imgFailed ? (
        <img
          src="/assets/aistudio/IMG-20261022-WA8378_482b1cc1.jpg"
          alt="ProVault logo"
          width={isLarge ? 168 : 120}
          height={isLarge ? 56 : 40}
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className={
            isLarge
              ? "h-14 w-auto rounded-xl object-contain select-none dark:bg-white dark:px-2 dark:py-1"
              : "h-9 sm:h-10 w-auto rounded-lg object-contain select-none dark:bg-white dark:px-1.5 dark:py-0.5"
          }
        />
      ) : (
        <>
          <span
            className={`inline-flex items-center justify-center rounded-xl bg-[#2563EB] text-white ${
              isLarge ? "h-12 w-12" : "h-9 w-9"
            }`}
          >
            <svg
              viewBox="0 0 36 36"
              fill="none"
              className={isLarge ? "h-7 w-7" : "h-5 w-5"}
              aria-hidden="true"
            >
              <path
                d="M18 3L6 8.2V17.4C6 25.1 11.1 31.9 18 33.8C24.9 31.9 30 25.1 30 17.4V8.2L18 3Z"
                stroke="currentColor"
                strokeWidth="2.6"
                strokeLinejoin="round"
              />
              <path
                d="M14 16V13.5C14 11.3 15.8 9.5 18 9.5C20.2 9.5 22 11.3 22 13.5V16"
                stroke="currentColor"
                strokeWidth="2.6"
                strokeLinecap="round"
              />
              <path
                d="M12.5 16H23.5V20.5C23.5 22.4 22 24 20 24H17.5V27.2L14 25C13 24.3 12.5 23.2 12.5 22V16Z"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <span
            className={`font-extrabold tracking-tight text-slate-900 ${
              isLarge ? "text-3xl" : "text-lg sm:text-xl"
            }`}
          >
            Pro<span className="text-[#2563EB]">Vault</span>
          </span>
        </>
      )}
    </Link>
  );
}
