/**
 * Mawid React example: the page around the calendar.
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { useState } from 'react';
import { Calendar } from './Calendar.jsx';
import { resources, provider } from '../../clinic.js';

export function App() {
  const [theme, setTheme] = useState('light');
  const [shown, setShown] = useState(true);
  return (
    <main className={theme}>
      <header>
        <h1>Mawid in React</h1>
        <button type="button" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>{theme === 'light' ? 'Dark' : 'Light'}</button>
        <button type="button" onClick={() => setShown(!shown)}>{shown ? 'Remove the calendar' : 'Show the calendar'}</button>
      </header>
      {shown && <Calendar resources={resources} provider={provider} theme={theme} />}
    </main>
  );
}
