import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
import { initLanguage } from './i18n';

initLanguage().then(() => createRoot(document.getElementById('root')!).render(<App />));
