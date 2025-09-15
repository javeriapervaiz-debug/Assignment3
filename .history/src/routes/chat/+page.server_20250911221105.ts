// src/routes/chat/+page.server.ts

import { redirect } from '@sveltejs/kit';
import { getOrCreateActiveSession } from '$lib/server/db/chat';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
  // Get the current session
  const session = await locals.auth();
  
  if (!session?.user?.id) {
    throw redirect(302, '/login');
  }

  try {
    // Get or create an active session for the user
    const chatSession = await getOrCreateActiveSession(session.user.id);
    
    // Redirect to the specific session page
    throw redirect(302, `/chat/${chatSession.id}`);
  } catch (err) {
    console.error('Error creating/loading chat session:', err);
    // If there's an error, still redirect to a new session
    throw redirect(302, '/chat/new');
  }
};
