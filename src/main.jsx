import { createRoot } from 'react-dom/client';
import { Limite } from './ui';
import Nuvem from './Nuvem';
import './style.css';

createRoot(document.querySelector('#root')).render(<Limite><Nuvem /></Limite>);
