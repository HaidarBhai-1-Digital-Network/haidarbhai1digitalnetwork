import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { captureAndStripSetupTokenFromWindow } from './utils/setupUrl.js';

captureAndStripSetupTokenFromWindow();

createRoot(document.getElementById('root')!).render(<App />);

