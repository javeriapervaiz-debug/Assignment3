<script lang="ts">
  import { onMount, afterUpdate } from 'svelte';
  import { page } from '$app/stores';
  import type { PageData } from './$types';
  import ChatMessageComponent from '$lib/components/ChatMessage.svelte';
  
  export let data: PageData;
  
  // Custom message interface that includes ID
  interface Message {
    id: string;
    role: 'user' | 'assistant' | 'system';
    content: string;
  }
  
  // Tree structure state for branch navigation
  let messageBranches: Map<string, any[]> = new Map();
  let currentBranchIndex: Map<string, number> = new Map();
  let editingMessageId: string | null = null;
  let regeneratingMessageId: string | null = null;
  
  // ========================
  // CONSOLIDATED CHAT STATE
  // ========================
  
  let messagesContainer: HTMLDivElement;
  let isAtBottom = true;
  let currentSessionId: string = data.sessionId;
  
  // Main reactive messages array - this is the single source of truth
  let messages: Message[] = data.messages.map((msg: any) => ({
        ...msg,
    id: msg.id || crypto.randomUUID()
  }));
  
  // Chat state
  let isLoading = false;
  let error: string | null = null;
  let input = '';
  
  // ========================
  // UTILITY FUNCTIONS
  // ========================
  
  function scrollToBottom() {
    if (messagesContainer && isAtBottom) {
      messagesContainer.scrollTop = messagesContainer.scrollHeight;
    }
  }
  
  function handleScroll() {
    if (!messagesContainer) return;
    const { scrollTop, scrollHeight, clientHeight } = messagesContainer;
    isAtBottom = scrollTop + clientHeight >= scrollHeight - 10;
  }
  
  // ========================
  // MAIN CHAT FUNCTIONALITY
  // ========================
  
  async function sendMessage(content: string) {
    if (!content.trim() || isLoading) return;
    
    console.log('🚀 Sending message:', content);
    
    // Add user message immediately
    const userMessage: Message = {
      id: crypto.randomUUID(),
      role: 'user',
      content: content.trim()
    };
    
    // Create assistant placeholder with consistent ID
    const assistantMessageId = crypto.randomUUID();
    const assistantMessage: Message = {
      id: assistantMessageId,
      role: 'assistant',
      content: ''
    };
    
    // Update messages array - this will trigger reactivity
    messages = [...messages, userMessage, assistantMessage];
    
    isLoading = true;
    error = null;
    input = ''; // Clear input
    
    console.log('📝 Messages array updated, current length:', messages.length);
    
    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: messages.slice(0, -1), // Exclude empty assistant message
          sessionId: currentSessionId
        })
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || `HTTP error! status: ${response.status}`);
      }
      
      console.log('✅ API response received, starting stream processing');
      
      // Handle streaming response
      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error('No response body');
      }
      
      const decoder = new TextDecoder();
      let assistantContent = '';
      
      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          console.log('🏁 Stream completed, final content length:', assistantContent.length);
          break;
        }
        
        const chunk = decoder.decode(value);
        const lines = chunk.split('\n');
        
        for (const line of lines) {
          if (line.startsWith('0:')) {
            const content = line.slice(2);
            assistantContent += content;
            
            // CRITICAL: Update messages array to trigger Svelte reactivity
            messages = messages.map(msg => 
              msg.id === assistantMessageId 
                ? { ...msg, content: assistantContent }
                : msg
            );
            
            // Force scroll after each update
            setTimeout(scrollToBottom, 10);
          }
        }
      }
      
      console.log('✅ Streaming complete, final assistant message:', assistantContent);
      
    } catch (err) {
      console.error('❌ Chat error:', err);
      error = err instanceof Error ? err.message : 'An error occurred';
      
      // Remove the placeholder assistant message on error
      messages = messages.filter(msg => msg.id !== assistantMessageId);
    } finally {
      isLoading = false;
    }
  }
  
  // ========================
  // INPUT HANDLING
  // ========================
  
  function handleSubmit(event: Event) {
    event.preventDefault();
    if (!input.trim() || isLoading) return;
    sendMessage(input);
  }
  
  function handleKeydown(event: KeyboardEvent) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      if (!input.trim() || isLoading) return;
      sendMessage(input);
    }
  }
  
  // ========================
  // EDIT AND REGENERATE HANDLERS
  // ========================
  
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
        id: crypto.randomUUID(),
        role: 'assistant' as const,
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
  
  // ========================
  // QUICK ACTIONS
  // ========================
  
  function handleQuickAction(action: string) {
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
      sendMessage(message);
    }
  }
  
  // ========================
  // LIFECYCLE
  // ========================
  
  onMount(() => {
    document.title = `${data.session.title} - AI Chat - Auth App`;
    scrollToBottom();
  });
  
  // Watch for messages changes to scroll to bottom
  $: if (messages) {
    setTimeout(scrollToBottom, 50);
  }
  
  afterUpdate(() => {
    scrollToBottom();
  });
</script>

<svelte:head>
  <title>{data.session.title} - AI Chat Assistant - Auth App</title>
  <meta name="description" content="Continue your conversation with our AI assistant. Get help with platform features, technical support, and security guidance." />
</svelte:head>

<div class="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900">
  <!-- Header -->
  <div class="bg-slate-800/50 backdrop-blur-sm border-b border-slate-700/50">
    <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
      <div class="flex items-center justify-between">
        <div class="flex items-center space-x-4">
          <a 
            href="/chat" 
            class="flex items-center space-x-2 text-white hover:text-purple-300 transition-colors duration-200"
          >
            <svg class="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            <span class="font-medium">Back to Chat</span>
          </a>
          
          <div class="h-6 w-px bg-slate-600"></div>
          
          <div class="flex items-center space-x-3">
            <div class="w-8 h-8 bg-gradient-to-r from-emerald-500 to-teal-500 rounded-full flex items-center justify-center">
              <svg class="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
              </svg>
            </div>
            <div>
              <h1 class="text-xl font-semibold text-white">{data.session.title}</h1>
              <p class="text-sm text-gray-400">Session: {data.sessionId.slice(0, 8)}...</p>
            </div>
          </div>
        </div>
        
        <div class="flex items-center space-x-4">
          <!-- Status Indicator -->
          <div class="flex items-center space-x-2 {isLoading ? 'text-emerald-400' : 'text-gray-400'}">
            <div class="w-2 h-2 bg-current rounded-full {isLoading ? 'animate-pulse' : ''}"></div>
            <span class="text-sm font-medium">{isLoading ? 'AI Thinking...' : 'Ready'}</span>
          </div>
          
          <!-- Message Count -->
          <div class="flex items-center space-x-2 text-gray-400">
            <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
            </svg>
            <span class="text-sm">{messages.length} messages</span>
          </div>
          
          <!-- Help Button -->
          <a 
            href="/faq" 
            class="flex items-center space-x-2 px-3 py-2 bg-slate-700/50 hover:bg-slate-600/50 text-gray-300 rounded-lg transition-colors duration-200"
          >
            <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span class="text-sm">FAQ</span>
          </a>
        </div>
      </div>
    </div>
  </div>
  
  <!-- Main Chat Area -->
  <div class="max-w-4xl mx-auto h-[calc(100vh-80px)] flex flex-col">
    <!-- Messages Container -->
    <div 
      bind:this={messagesContainer}
      on:scroll={handleScroll}
      class="flex-1 overflow-y-auto p-6 space-y-6"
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
          </div>
        </div>
      {:else}
        <!-- Messages List - Using ChatMessage Component -->
        {#each messages as message (message.id)}
          <div class="flex {message.role === 'user' ? 'justify-end' : 'justify-start'} mb-6">
            <div class="flex max-w-[80%] {message.role === 'user' ? 'flex-row-reverse' : 'flex-row'} items-start space-x-3">
              <!-- Avatar -->
              <div class="flex-shrink-0">
                {#if message.role === 'user'}
                  <div class="w-8 h-8 bg-gradient-to-r from-purple-500 to-pink-500 rounded-full flex items-center justify-center">
                    <svg class="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                    </svg>
                  </div>
                {:else}
                  <div class="w-8 h-8 bg-gradient-to-r from-emerald-500 to-teal-500 rounded-full flex items-center justify-center">
                    <svg class="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                    </svg>
                  </div>
                {/if}
              </div>
              
              <!-- Message Content -->
              <div class="flex flex-col {message.role === 'user' ? 'items-end' : 'items-start'} w-full">
                <!-- Branch Navigation (if multiple branches exist) -->
                {#if messageBranches.has(message.id) && messageBranches.get(message.id).length > 1}
                  <div class="mb-2 flex items-center space-x-2 text-xs text-gray-400">
                    <button
                      on:click={() => handleBranchChange(message.id, Math.max(0, (currentBranchIndex.get(message.id) || 0) - 1))}
                      disabled={(currentBranchIndex.get(message.id) || 0) === 0}
                      class="p-1 rounded hover:bg-slate-700/50 disabled:opacity-50 disabled:cursor-not-allowed"
                      aria-label="Previous branch"
                    >
                      <svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
                      </svg>
                    </button>
                    <span>Branch {(currentBranchIndex.get(message.id) || 0) + 1} of {messageBranches.get(message.id).length}</span>
                    <button
                      on:click={() => handleBranchChange(message.id, Math.min(messageBranches.get(message.id).length - 1, (currentBranchIndex.get(message.id) || 0) + 1))}
                      disabled={(currentBranchIndex.get(message.id) || 0) === messageBranches.get(message.id).length - 1}
                      class="p-1 rounded hover:bg-slate-700/50 disabled:opacity-50 disabled:cursor-not-allowed"
                      aria-label="Next branch"
                    >
                      <svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
                      </svg>
                    </button>
                  </div>
                {/if}
                
                <!-- Message Bubble -->
                <div class="
                  px-4 py-3 rounded-2xl shadow-lg backdrop-blur-sm relative group
                  {message.role === 'user'
                    ? 'bg-gradient-to-r from-purple-600 to-pink-600 text-white' 
                    : 'bg-slate-800/50 border border-slate-700/50 text-gray-100'
                  }
                ">
                  {#if isLoading && message.role === 'assistant' && message.content === ''}
                    <!-- Loading state for empty assistant message -->
                    <div class="flex items-center space-x-2">
                      <div class="flex space-x-1">
                        <div class="w-2 h-2 bg-emerald-400 rounded-full animate-bounce"></div>
                        <div class="w-2 h-2 bg-emerald-400 rounded-full animate-bounce" style="animation-delay: 0.1s"></div>
                        <div class="w-2 h-2 bg-emerald-400 rounded-full animate-bounce" style="animation-delay: 0.2s"></div>
                      </div>
                      <span class="text-sm text-gray-400">AI is thinking...</span>
                    </div>
                  {:else}
                    <!-- CRITICAL: Direct content rendering for maximum reactivity -->
                    <div class="prose prose-invert max-w-none">
                      {#if typeof message.content === 'string'}
                        {@html message.content}
                      {:else}
                        {JSON.stringify(message.content)}
                      {/if}
                    </div>
                  {/if}
                </div>
                
                <!-- Action Buttons -->
                <div class="mt-2 flex items-center space-x-2 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                  {#if message.role === 'user'}
                    <button
                      on:click={() => handleEditMessage(message.id, message.content)}
                      disabled={editingMessageId === message.id}
                      class="flex items-center space-x-1 px-2 py-1 text-xs bg-slate-700/50 hover:bg-slate-600/50 text-gray-300 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                      </svg>
                      <span>{editingMessageId === message.id ? 'Editing...' : 'Edit'}</span>
                    </button>
                  {/if}
                  
                  {#if message.role === 'assistant'}
                    <button
                      on:click={() => handleRegenerateMessage(message.id)}
                      disabled={regeneratingMessageId === message.id}
                      class="flex items-center space-x-1 px-2 py-1 text-xs bg-slate-700/50 hover:bg-slate-600/50 text-gray-300 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                      </svg>
                      <span>{regeneratingMessageId === message.id ? 'Regenerating...' : 'Regenerate'}</span>
                    </button>
                  {/if}
                </div>
                
                <!-- Timestamp -->
                <div class="mt-1 text-xs text-gray-400 px-2">
                  {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </div>
              </div>
            </div>
          </div>
        {/each}
      {/if}
      
      <!-- Error Display -->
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
    <div class="flex-shrink-0 p-6">
      <div class="bg-slate-800/50 backdrop-blur-sm border border-slate-700/50 rounded-2xl p-4">
        <form on:submit={handleSubmit} class="flex items-end space-x-3">
          <!-- Text Input -->
          <div class="flex-1 relative">
            <textarea
              bind:value={input}
              on:keydown={handleKeydown}
              disabled={isLoading}
              placeholder="Type your message..."
              class="
                w-full px-4 py-3 bg-slate-700/50 border border-slate-600 rounded-xl
                text-white placeholder-gray-400 resize-none
                focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent
                disabled:opacity-50 disabled:cursor-not-allowed
                backdrop-blur-sm transition-all duration-200
              "
              rows="1"
              maxlength="2000"
            ></textarea>
            
            <!-- Character Count -->
            <div class="absolute bottom-2 right-2 text-xs text-gray-400">
              {input.length}/2000
            </div>
          </div>
          
          <!-- Send Button -->
          <button
            type="submit"
            disabled={isLoading || !input.trim()}
            class="
              flex-shrink-0 w-12 h-12 bg-gradient-to-r from-purple-600 to-pink-600
              text-white rounded-xl flex items-center justify-center
              hover:from-purple-700 hover:to-pink-700
              focus:outline-none focus:ring-2 focus:ring-purple-500 focus:ring-offset-2 focus:ring-offset-slate-800
              disabled:opacity-50 disabled:cursor-not-allowed
              transition-all duration-200 shadow-lg
            "
          >
            {#if isLoading}
              <svg class="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
            {:else}
              <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
              </svg>
            {/if}
          </button>
        </form>
        
        <!-- Quick Actions -->
        <div class="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            on:click={() => handleQuickAction('help')}
            disabled={isLoading}
            class="px-3 py-1 text-xs bg-slate-700/50 text-gray-300 rounded-lg hover:bg-slate-600/50 transition-colors duration-200 disabled:opacity-50"
          >
            Need Help?
          </button>
          <button
            type="button"
            on:click={() => handleQuickAction('features')}
            disabled={isLoading}
            class="px-3 py-1 text-xs bg-slate-700/50 text-gray-300 rounded-lg hover:bg-slate-600/50 transition-colors duration-200 disabled:opacity-50"
          >
            Platform Features
          </button>
          <button
            type="button"
            on:click={() => handleQuickAction('security')}
            disabled={isLoading}
            class="px-3 py-1 text-xs bg-slate-700/50 text-gray-300 rounded-lg hover:bg-slate-600/50 transition-colors duration-200 disabled:opacity-50"
          >
            Security Tips
          </button>
        </div>
      </div>
    </div>
  </div>
  
  <!-- Footer Info -->
  <div class="bg-slate-800/30 backdrop-blur-sm border-t border-slate-700/50">
    <div class="max-w-7xl mx-auto px-4 py-3">
      <div class="flex items-center justify-between text-sm text-gray-400">
        <div class="flex items-center space-x-4">
          <span>💡 Tip: Ask about platform features, security, or technical support</span>
        </div>
        <div class="flex items-center space-x-4">
          <span>Powered by Gemini AI</span>
          <span>•</span>
          <span>Secure & Private</span>
          <span>•</span>
          <span>Messages Saved to Database</span>
          <span>•</span>
          <span>Created: {new Date(data.session.createdAt).toLocaleDateString()}</span>
        </div>
      </div>
    </div>
  </div>
</div>

<style>
  /* Custom scrollbar for chat messages */
  :global(textarea) {
    resize: none;
    min-height: 48px;
    max-height: 120px;
  }
  
  /* Auto-grow textarea */
  :global(textarea:not([rows])) {
    height: auto;
  }
</style>