// Post-login legacy migration assistant. Hidden by default so stale localStorage keys
// never block the bottom-right studio UI or trigger unauthenticated popups.
import React from 'react';
import { SessionUser } from '../services/authClient';

export default function MigrationWizard(_props: { user: SessionUser }) {
  return null;
}
