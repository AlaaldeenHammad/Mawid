/**
 * Mawid React example: entry. StrictMode mounts every component twice in development,
 * which is a good test of the cleanup in Calendar.jsx.
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.jsx';
import './app.css';

createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>);
