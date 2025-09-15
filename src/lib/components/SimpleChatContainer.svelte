<script lang="ts">
  import { onMount, afterUpdate } from 'svelte';
  import type { CoreMessage } from 'ai';
  import ChatMessage from './ChatMessage.svelte';
  import ChatInput from './ChatInput.svelte';
  import ChatSessionManager from './ChatSessionManager.svelte';
  
  export let initialMessages: any[] = [];
  export let showSessionManager: boolean = true;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  export let sessionId: string | null = null;
  export let messageBranches: Map<string, any[]> = new Map();
  
  let messagesContainer: HTMLDivElement;
  let isAtBottom = true;
  let currentSessionId: string | null = null;
  let sessions: any[] = [];
  let sessionsLoading = false;
  // Ensure all messages have unique IDs
  let messages: any[] = [...initialMessages].map(msg => ({
    ...msg,
    id: msg.id || crypto.randomUUID()
  }));
  let isLoading = false;
  let error: string | null = null;
  let input = '';
  
  // Tree structure state
  let currentBranchIndex: Map<string, number> = new Map();
  let editingMessageId: string | null = null;
  let regeneratingMessageId: string | null = null;
  
  // Auto-scroll to bottom when new messages arrive
  function scrollToBottom() {
    if (messagesContainer && isAtBottom) {
      messagesContainer.scrollTop = messagesContainer.scrollHeight;
    }
  }
  
  // Handle scroll events to detect if user is at bottom
  function handleScroll() {
    if (!messagesContainer) return;
    
    const { scrollTop, scrollHeight, clientHeight } = messagesContainer;
    isAtBottom = scrollTop + clientHeight >= scrollHeight - 10;
  }
  
  // Handle quick actions
  function handleQuickAction(event: CustomEvent) {
    const { action } = event.detail;
    
    let message = '';
    switch (action) {
      case 'help':
        message = 'What features does this platform offer?';
        break;
      case 'security':
        message = 'How secure is this authentication system?';
        break;
      case 'features':
        message = 'Tell me about the main features of this application.';
        break;
      case 'support':
        message = 'I need help with my account. Can you assist me?';
        break;
    }
    
    if (message) {
      input = message;
      handleSendMessage(message);
    }
  }
  
  // Handle sending messages
  function handleSend(event: CustomEvent) {
    const { message } = event.detail;
    handleSendMessage(message);
  }
  
  // Custom submit handler to include sessionId
  function handleCustomSubmit(event: Event) {
    event.preventDefault();
    if (!input.trim() || isLoading) return;
    handleSendMessage(input);
  }
  
  // Send message with streaming - FIXED REACTIVITY BUG
  async function handleSendMessage(content: string) {
    if (!content.trim() || isLoading) return;
    
    // Add user message to messages
    const userMessage = {
      id: crypto.randomUUID(), // Use crypto.randomUUID for better uniqueness
      role: 'user',
      content: content.trim()
    };
    
    messages = [...messages, userMessage];
    isLoading = true;
    error = null;
    
    // Add placeholder for assistant message
    const assistantMessageId = crypto.randomUUID();
    let assistantMessage = {
      id: assistantMessageId,
      role: 'assistant',
      content: ''
    };
    
    messages = [...messages, assistantMessage];
    input = ''; // Clear input
    
    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          messages: messages.slice(0, -1), // Exclude the placeholder assistant message
          sessionId: currentSessionId
        })
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || `HTTP error! status: ${response.status}`);
      }
      
      // Handle streaming response
      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error('No response body');
      }
      
      const decoder = new TextDecoder();
      let assistantContent = '';
      
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        
        const chunk = decoder.decode(value);
        const lines = chunk.split('\n');
        
        for (const line of lines) {
          if (line.startsWith('0:')) {
            const content = line.slice(2);
            assistantContent += content;
            
            // FIX: Create new messages array instead of mutating
            // This ensures Svelte detects the change and triggers reactivity
            messages = messages.map(msg => 
              msg.id === assistantMessageId 
                ? { ...msg, content: assistantContent }
                : msg
            );
          }
        }
      }
      
      // Update current session ID from response headers if available
      const sessionIdHeader = response.headers.get('X-Session-ID');
      if (sessionIdHeader) {
        currentSessionId = sessionIdHeader;
      }
      
    } catch (err) {
      console.error('Chat error:', err);
      error = err instanceof Error ? err.message : 'An error occurred';
      
      // Remove the placeholder assistant message on error
      messages = messages.filter(msg => msg.id !== assistantMessageId);
    } finally {
      isLoading = false;
    }
  }
  
  // Load chat sessions
  async function loadSessions() {
    sessionsLoading = true;
    try {
      const response = await fetch('/api/chat/sessions');
      if (response.ok) {
        const data = await response.json();
        sessions = data.sessions || [];
      }
    } catch (error) {
      console.error('Error loading sessions:', error);
    } finally {
      sessionsLoading = false;
    }
  }
  
  // Handle session selection
  async function handleSessionSelect(event: CustomEvent) {
    const { sessionId } = event.detail;
    currentSessionId = sessionId;
    
    // Load messages for this session
    try {
      const response = await fetch(`/api/chat/sessions/${sessionId}`);
      if (response.ok) {
        const data = await response.json();
        messages = data.messages || [];
      }
    } catch (error) {
      console.error('Error loading session messages:', error);
    }
  }
  
  // Handle creating new session
  async function handleCreateSession(event: CustomEvent) {
    const { title } = event.detail;
    try {
      const response = await fetch('/api/chat/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title })
      });
      
      if (response.ok) {
        const data = await response.json();
        sessions = [data.session, ...sessions];
        currentSessionId = data.session.id;
        messages = [];
      }
    } catch (error) {
      console.error('Error creating session:', error);
    }
  }
  
  // Handle deleting session
  async function handleDeleteSession(event: CustomEvent) {
    const { sessionId } = event.detail;
    try {
      const response = await fetch('/api/chat/sessions', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId })
      });
      
      if (response.ok) {
        sessions = sessions.filter(s => s.id !== sessionId);
        if (currentSessionId === sessionId) {
          currentSessionId = null;
          messages = [];
        }
      }
    } catch (error) {
      console.error('Error deleting session:', error);
    }
  }
  
  // Handle renaming session
  async function handleRenameSession(event: CustomEvent) {
    const { sessionId, title } = event.detail;
    try {
      const response = await fetch(`/api/chat/sessions/${sessionId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title })
      });
      
      if (response.ok) {
        sessions = sessions.map(s => 
          s.id === sessionId ? { ...s, title } : s
        );
      }
    } catch (error) {
      console.error('Error renaming session:', error);
    }
  }
  
  // Handle editing a message
  async function handleEditMessage(messageId: string, newContent: string) {
    if (!currentSessionId) return;
    
    editingMessageId = messageId;
    error = null;
    let assistantMessage: { id: string; role: string; content: string } | null = null;
    
    try {
      const response = await fetch('/api/chat/edit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messageId,
          newContent,
          sessionId: currentSessionId
        })
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || `HTTP error! status: ${response.status}`);
      }
      
      // Handle streaming response for the new branch
      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error('No response body');
      }
      
      const decoder = new TextDecoder();
      let assistantContent = '';
      
      // Find the user message and update it
      messages = messages.map(msg => 
        msg.id === messageId 
          ? { ...msg, content: newContent }
          : msg
      );
      
      // Add new assistant message placeholder
      assistantMessage = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: ''
      };
      
      messages = [...messages, assistantMessage];
      
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        
        const chunk = decoder.decode(value);
        const lines = chunk.split('\n');
        
        for (const line of lines) {
          if (line.startsWith('0:')) {
            const content = line.slice(2);
            assistantContent += content;
            
            // Update the assistant message content
            if (assistantMessage) {
              messages = messages.map(msg => 
                msg.id === assistantMessage!.id 
                  ? { ...msg, content: assistantContent }
                  : msg
              );
            }
          }
        }
      }
      
    } catch (err) {
      console.error('Edit message error:', err);
      error = err instanceof Error ? err.message : 'An error occurred while editing the message';
      
      // Remove the placeholder assistant message on error
      if (assistantMessage) {
        messages = messages.filter(msg => msg.id !== assistantMessage!.id);
      }
    } finally {
      editingMessageId = null;
    }
  }
  
  // Handle regenerating a message
  async function handleRegenerateMessage(messageId: string) {
    if (!currentSessionId) return;
    
    regeneratingMessageId = messageId;
    error = null;
    
    try {
      const response = await fetch('/api/chat/regenerate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messageId,
          sessionId: currentSessionId
        })
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || `HTTP error! status: ${response.status}`);
      }
      
      // Handle streaming response for the new branch
      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error('No response body');
      }
      
      const decoder = new TextDecoder();
      let assistantContent = '';
      
      // Find the assistant message and update it
      const messageIndex = messages.findIndex(msg => msg.id === messageId);
      if (messageIndex !== -1) {
        // Clear the existing content and show loading
        messages[messageIndex] = { ...messages[messageIndex], content: '' };
        messages = [...messages];
      }
      
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        
        const chunk = decoder.decode(value);
        const lines = chunk.split('\n');
        
        for (const line of lines) {
          if (line.startsWith('0:')) {
            const content = line.slice(2);
            assistantContent += content;
            
            // Update the assistant message content
            messages = messages.map(msg => 
              msg.id === messageId 
                ? { ...msg, content: assistantContent }
                : msg
            );
          }
        }
      }
      
    } catch (err) {
      console.error('Regenerate message error:', err);
      error = err instanceof Error ? err.message : 'An error occurred while regenerating the message';
    } finally {
      regeneratingMessageId = null;
    }
  }
  
  // Handle branch change for a specific message
  function handleBranchChange(messageId: string, branchIndex: number) {
    currentBranchIndex.set(messageId, branchIndex);
    currentBranchIndex = new Map(currentBranchIndex);
    
    // Update the message content based on the selected branch
    const branches = messageBranches.get(messageId);
    if (branches && branches[branchIndex]) {
      messages = messages.map(msg => 
        msg.id === messageId 
          ? { ...msg, content: branches[branchIndex].content }
          : msg
      );
    }
  }
  
  onMount(async () => {
    // Set current session ID from prop if provided
    if (sessionId) {
      currentSessionId = sessionId;
    }
    
    // Don't reinitialize messages if they're already set from props
    // They were already initialized in the script section
    
    // Initialize message branches from prop
    messageBranches = new Map(messageBranches);
    
    scrollToBottom();
    await loadSessions();
  });
  
  // Update currentSessionId when sessionId prop changes
  $: if (sessionId && sessionId !== currentSessionId) {
    currentSessionId = sessionId;
  }
  
  // React to initialMessages prop changes (for session switching)
  $: if (initialMessages && initialMessages.length !== messages.length) {
    // Only update if this looks like a session switch (different message count)
    // Don't update during active streaming (when we're just adding messages)
    if (!isLoading) {
      messages = [...initialMessages].map(msg => ({
        ...msg,
        id: msg.id || crypto.randomUUID()
      }));
    }
  }
  
  // Watch for messages changes to scroll to bottom
  $: if (messages) {
    setTimeout(scrollToBottom, 50);
  }
  
  afterUpdate(() => {
    scrollToBottom();
  });
</script>

<div class="flex h-full bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900">
  <!-- Session Manager Sidebar -->
  {#if showSessionManager}
    <div class="w-80 flex-shrink-0 border-r border-slate-700/50 p-4">
      <ChatSessionManager 
        {sessions}
        {currentSessionId}
        isLoading={sessionsLoading}
        on:session-select={handleSessionSelect}
        on:create-session={handleCreateSession}
        on:delete-session={handleDeleteSession}
        on:rename-session={handleRenameSession}
      />
    </div>
  {/if}
  
  <!-- Main Chat Area -->
  <div class="flex-1 flex flex-col">
    <!-- Chat Header -->
    <div class="flex-shrink-0 bg-slate-800/50 backdrop-blur-sm border-b border-slate-700/50 p-4">
      <div class="flex items-center justify-between">
        <div class="flex items-center space-x-3">
          <div class="w-10 h-10 bg-gradient-to-r from-emerald-500 to-teal-500 rounded-full flex items-center justify-center">
            <svg class="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
          </div>
          <div>
            <h2 class="text-lg font-semibold text-white">AI Assistant</h2>
            <p class="text-sm text-gray-400">Powered by Gemini AI</p>
          </div>
        </div>
        
        <div class="flex items-center space-x-2">
          {#if isLoading}
            <div class="flex items-center space-x-2 text-emerald-400">
              <div class="w-2 h-2 bg-emerald-400 rounded-full animate-pulse"></div>
              <span class="text-sm">Online</span>
            </div>
          {:else}
            <div class="flex items-center space-x-2 text-gray-400">
              <div class="w-2 h-2 bg-gray-400 rounded-full"></div>
              <span class="text-sm">Ready</span>
            </div>
          {/if}
        </div>
      </div>
    </div>
  
    <!-- Messages Container -->
    <div 
      bind:this={messagesContainer}
      on:scroll={handleScroll}
      class="flex-1 overflow-y-auto p-4 space-y-4 chat-messages"
    >
        {#if messages.length === 0}
        <!-- Welcome Message -->
        <div class="text-center py-12">
          <div class="max-w-md mx-auto">
            <div class="w-16 h-16 bg-gradient-to-r from-purple-500 to-pink-500 rounded-full flex items-center justify-center mx-auto mb-4">
              <svg class="w-8 h-8 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
              </svg>
            </div>
            <h3 class="text-xl font-semibold text-white mb-2">Welcome to AI Assistant</h3>
            <p class="text-gray-400 text-sm mb-4">
              I'm here to help you with questions about the platform, security, features, and technical support.
            </p>
            <div class="bg-blue-500/10 border border-blue-500/20 rounded-lg p-3">
              <p class="text-blue-300 text-xs">
                <strong>💡 Tip:</strong> If you see an error, make sure your GEMINI_API_KEY is configured in the .env file.
              </p>
            </div>
          </div>
        </div>
      {:else}
        {#each messages as message (message.id)}
          <ChatMessage 
            {message} 
            onEdit={handleEditMessage}
            onRegenerate={handleRegenerateMessage}
            isEditing={editingMessageId === message.id}
            isRegenerating={regeneratingMessageId === message.id}
            currentBranch={currentBranchIndex.get(message.id) || 0}
            totalBranches={(messageBranches.get(message.id) || []).length || 1}
            onBranchChange={(branchIndex) => handleBranchChange(message.id, branchIndex)}
            isLoading={isLoading && message.role === 'assistant' && message === messages[messages.length - 1]}
          />
        {/each}
      {/if}
      
      {#if error}
        <div class="flex justify-center">
          <div class="bg-red-500/10 border border-red-500/20 rounded-xl p-4 max-w-md">
            <div class="flex items-start space-x-3">
              <svg class="w-5 h-5 text-red-400 mt-0.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z" />
              </svg>
              <div class="flex-1">
                <p class="text-red-300 text-sm font-medium mb-1">Chat Error</p>
                <p class="text-red-400 text-sm">{error}</p>
                {#if error.includes('AI service not configured')}
                  <div class="mt-3 p-2 bg-red-500/5 rounded-lg">
                    <p class="text-red-300 text-xs">
                      <strong>Setup Required:</strong> Please configure your GEMINI_API_KEY in the .env file. 
                      See GEMINI_API_SETUP.md for detailed instructions.
                    </p>
                  </div>
                {/if}
              </div>
            </div>
          </div>
        </div>
      {/if}
    </div>
  
    <!-- Chat Input -->
    <div class="flex-shrink-0 p-4">
      <form on:submit={handleCustomSubmit}>
        <ChatInput 
          disabled={isLoading}
          on:send={handleSend}
          on:quick-action={handleQuickAction}
          bind:value={input}
        />
      </form>
    </div>
  </div>
</div>
