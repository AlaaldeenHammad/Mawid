/**
 * Mawid React example: the calendar component (docs/guide/lifecycle.md, React).
 *
 *   - create() once, when the element exists; destroy() in the cleanup;
 *   - later changes through cal.set(), never by creating the calendar again;
 *   - the host books: createRequest gives the slot, the app saves through Mawid.
 *
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { useEffect, useRef } from 'react';
import { create } from '@alaaldeen.hammad/mawid';
import '@alaaldeen.hammad/mawid/css';

export function Calendar({ resources, provider, theme }) {
  const el = useRef(null);
  const cal = useRef(null);

  useEffect(() => {
    const c = create(el.current, { resources, provider, theme, label: 'Appointments', enableMultiMode: true });
    // the host's booking form; here it books "New patient" for the slot at once
    c.on('createRequest', ctx => {
      ctx.close();
      c.events.add({ resourceId: ctx.resourceId, start: ctx.start, end: ctx.end, title: 'New patient' }).catch(() => {});   // a refusal is shown by Mawid
    });
    c.on('warning', w => console.warn(`[mawid] ${w.code}: ${w.message}`));
    cal.current = c;
    return () => { c.destroy(); cal.current = null; };   // StrictMode mounts twice in development: this cleans up the first
  }, []);                                                // create once: resources and provider are read at create()

  useEffect(() => { cal.current?.set({ theme }); }, [theme]);

  return <div ref={el} className="calendar" />;
}
