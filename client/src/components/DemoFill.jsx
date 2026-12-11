import { Wand2 } from 'lucide-react';
import { useApiResource } from '../hooks/useApiResource.js';
import { Button } from './ui.jsx';
import { useToast } from '../context/ToastContext.jsx';

export function DemoFill(props) {
  if (!import.meta.env.DEV || import.meta.env.VITE_ENABLE_DEMO_MODE !== 'true' ||
      !['localhost','127.0.0.1'].includes(location.hostname)) return null;
  return 'enabled' in props ? <FillButton {...props} /> : <CheckedFill {...props} />;
}

function CheckedFill(props) {
  const capability = useApiResource('/capabilities');
  return <FillButton {...props} enabled={capability.data?.demoMode} />;
}

function FillButton({ enabled, onFill, label = "Fill Demo Data", hasValues }) {
  const toast = useToast();
  if (!enabled) return null;
  return <Button variant="secondary" size="sm" type="button" onClick={(event) => {
    const form = event.currentTarget.form;
    const filled = hasValues ?? (!form || Array.from(form.elements).some(input =>
      (['checkbox','radio'].includes(input.type) ? input.checked : 
        ['text','password','email','tel','textarea','number','select-one','date'].includes(input.type) && input.value.trim())));
    if (filled && !window.confirm('Fill this form with demo values? Existing entries may be replaced.')) return;
    onFill(event.currentTarget.form);
    toast('Demo values are ready to review.');
  }}><Wand2 size={14} /> {label}</Button>;
}

export function demoEvent() {
  const date = new Date();
  date.setDate(date.getDate() + 14);
  const day = [date.getFullYear(), String(date.getMonth()+1).padStart(2,'0'), String(date.getDate()).padStart(2,'0')].join('-');
  return { name:'Developer Meetup 2027', category:'Technology', venue:'New Delhi, India', mode:'offline',
    description:'A technology meetup bringing together developers to learn, collaborate and network.',
    startDate:day, endDate:day, startTime:'10:00', endTime:'16:00', organizerName:'Ankit Sharma' };
}

export function demoOrganization() {
  return { name:'TechNova Innovations', description:'A technology community organizing conferences, workshops and hackathons.',
    email:'technova-'+crypto.randomUUID()+'@example.com', phone:'+12025550142', password:'Demo!'+crypto.randomUUID() };
}
