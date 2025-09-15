<script lang="ts">
  import { useChat } from 'ai/svelte';
  import { onMount } from 'svelte';

  // Initialize useChat hook - this handles ALL streaming automatically
  const { messages, input, handleSubmit, isLoading, error } = useChat({
    api: '/api/chat',
    initialMessages: [],
    onFinish: (message) => {
      console.log('Message finished:', message);
    },
    onError: (error) => {
      console.error('Chat error:', error);
    }
  });

  let messagesContainer: HTMLDivElement;

  // Auto-scroll to bottom
  function scrollToBottom() {
    if (messagesContainer) {
      messagesContainer.scrollTop = messagesContainer.scrollHeight;
    }
  }

  // Watch for new messages and scroll
  $: if ($messages) {
    setTimeout(scrollToBottom, 50);
  }

  onMount(() => {
    scrollToBottom();
  });
</script>

<svelte:head>
  <title>AI Chat - Minimal Example</title>
</svelte:head>

<div class="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 p-4">
  <div class="max-w-4xl mx-auto h-[calc(100vh-2rem)] flex flex-col">
    
    <!-- Header -->
    <div class="bg-slate-800/50 backdrop-blur-sm border border-slate-700/50 rounded-t-xl p-4">
      <div class="flex items-center justify-between">
        <h1 class="text-xl font-semibold text-white">AI Chat Assistant</h1>
        <div class="flex items-center space-x-2 text-gray-400">
          <div class="w-2 h-2 bg-current rounded-full {$isLoading ? 'animate-pulse text-emerald-400' : ''}"></div>
          <span class="text-sm">{$isLoading ? 'AI Thinking...' : 'Ready'}</span>
        </div>
      </div>
    </div>

    <!-- Messages Container -->
    <div 
      bind:this={messagesContainer}
      class="flex-1 overflow-y-auto bg-slate-800/20 border-x border-slate-700/50 p-6 space-y-4"
    >
      {#if $messages.length === 0}
        <!-- Welcome Message -->
        <div class="text-center py-12">
          <div class="w-16 h-16 bg-gradient-to-r from-purple-500 to-pink-500 rounded-full flex items-center justify-center mx-auto mb-4">
            <svg class="w-8 h-8 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
            </svg>
          </div>
          <h3 class="text-xl font-semibold text-white mb-2">Welcome to AI Assistant</h3>
          <p class="text-gray-400 text-sm">Start a conversation with our AI assistant!</p>
        </div>
      {:else}
        <!-- Messages List - Automatic reactivity with useChat -->
        {#each $messages as message (message.id)}
          <div class="flex {message.role === 'user' ? 'justify-end' : 'justify-start'} mb-4">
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
              <div class="flex flex-col {message.role === 'user' ? 'items-end' : 'items-start'}">
                <div class="
                  px-4 py-3 rounded-2xl shadow-lg backdrop-blur-sm
                  {message.role === 'user'
                    ? 'bg-gradient-to-r from-purple-600 to-pink-600 text-white' 
                    : 'bg-slate-800/50 border border-slate-700/50 text-gray-100'
                  }
                ">
                  {#if $isLoading && message.role === 'assistant' && message === $messages[$messages.length - 1] && !message.content}
                    <!-- Loading state for streaming -->
                    <div class="flex items-center space-x-2">
                      <div class="flex space-x-1">
                        <div class="w-2 h-2 bg-emerald-400 rounded-full animate-bounce"></div>
                        <div class="w-2 h-2 bg-emerald-400 rounded-full animate-bounce" style="animation-delay: 0.1s"></div>
                        <div class="w-2 h-2 bg-emerald-400 rounded-full animate-bounce" style="animation-delay: 0.2s"></div>
                      </div>
                      <span class="text-sm text-gray-400">AI is thinking...</span>
                    </div>
                  {:else}
                    <!-- Message content - automatically reactive -->
                    <div class="prose prose-invert max-w-none">
                      {message.content}
                    </div>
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
      {#if $error}
        <div class="flex justify-center">
          <div class="bg-red-500/10 border border-red-500/20 rounded-xl p-4 max-w-md">
            <div class="flex items-start space-x-3">
              <svg class="w-5 h-5 text-red-400 mt-0.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z" />
              </svg>
              <div class="flex-1">
                <p class="text-red-300 text-sm font-medium mb-1">Chat Error</p>
                <p class="text-red-400 text-sm">{$error.message}</p>
              </div>
            </div>
          </div>
        </div>
      {/if}
    </div>
    
    <!-- Chat Input -->
    <div class="bg-slate-800/50 backdrop-blur-sm border border-slate-700/50 rounded-b-xl p-4">
      <form on:submit={handleSubmit} class="flex items-end space-x-3">
        <!-- Text Input -->
        <div class="flex-1 relative">
          <textarea
            bind:value={$input}
            disabled={$isLoading}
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
            on:keydown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSubmit(e);
              }
            }}
          ></textarea>
          
          <!-- Character Count -->
          <div class="absolute bottom-2 right-2 text-xs text-gray-400">
            {$input.length}/2000
          </div>
        </div>
        
        <!-- Send Button -->
        <button
          type="submit"
          disabled={$isLoading || !$input.trim()}
          class="
            flex-shrink-0 w-12 h-12 bg-gradient-to-r from-purple-600 to-pink-600
            text-white rounded-xl flex items-center justify-center
            hover:from-purple-700 hover:to-pink-700
            focus:outline-none focus:ring-2 focus:ring-purple-500 focus:ring-offset-2 focus:ring-offset-slate-800
            disabled:opacity-50 disabled:cursor-not-allowed
            transition-all duration-200 shadow-lg
          "
        >
          {#if $isLoading}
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
          on:click={() => $input = 'What features does this platform offer?'}
          disabled={$isLoading}
          class="px-3 py-1 text-xs bg-slate-700/50 text-gray-300 rounded-lg hover:bg-slate-600/50 transition-colors duration-200 disabled:opacity-50"
        >
          Platform Features
        </button>
        <button
          type="button"
          on:click={() => $input = 'How secure is this authentication system?'}
          disabled={$isLoading}
          class="px-3 py-1 text-xs bg-slate-700/50 text-gray-300 rounded-lg hover:bg-slate-600/50 transition-colors duration-200 disabled:opacity-50"
        >
          Security Info
        </button>
        <button
          type="button"
          on:click={() => $input = 'I need help with my account. Can you assist me?'}
          disabled={$isLoading}
          class="px-3 py-1 text-xs bg-slate-700/50 text-gray-300 rounded-lg hover:bg-slate-600/50 transition-colors duration-200 disabled:opacity-50"
        >
          Get Help
        </button>
      </div>
    </div>
  </div>
</div>

<style>
  /* Custom scrollbar */
  :global(*::-webkit-scrollbar) {
    width: 6px;
  }
  :global(*::-webkit-scrollbar-track) {
    background: rgba(30, 41, 59, 0.1);
  }
  :global(*::-webkit-scrollbar-thumb) {
    background: rgba(148, 163, 184, 0.3);
    border-radius: 3px;
  }
  :global(*::-webkit-scrollbar-thumb:hover) {
    background: rgba(148, 163, 184, 0.5);
  }
  
  /* Auto-grow textarea */
  textarea {
    resize: none;
    min-height: 48px;
    max-height: 120px;
  }
</style>
