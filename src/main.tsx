import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {registerProVaultServiceWorker} from './hooks/usePWAInstall.ts';
import './index.css';

registerProVaultServiceWorker();

createRoot(document.getElementById('root')!).render(<App />);
