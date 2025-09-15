<script lang="ts">
  import { useChat } from 'ai/svelte';
  import { onMount } from 'svelte';

  // This is the CORRECT way to use Vercel AI SDK
  const { messages, input, handleSubmit, isLoading, error } = useChat({
    api: '/api/chat',
    initialMessages: [],
  });

  let messagesContainer: HTMLDivElement;

  function scrollToBottom() {
    if (messagesContainer) {
      messagesContainer.scrollTop = messagesContainer.scrollHeight;
    }
  }

  // Watch for new messages and scroll - this will work with streaming!
  $: if ($messages) {
    setTimeout(scrollToBottom, 50);
  }

  onMount(() => {
    scrollToBottom();
  });
</script>

<svelte:head>
  <title>Chat Test - useChat Hook</title>
</svelte:head>

<div class="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 p-4">
  <div class="max-w-4xl mx-auto h-[calc(100vh-2rem)] flex flex-col">
    
    <!-- Header -->
    <div class="bg-slate-800/50 backdrop-blur-sm border border-slate-700/50 rounded-t-xl p-4">
      <div class="flex items-center justify-between">
        <h1 class="text-xl font-semibold text-white">AI Chat Test (useChat Hook)</h1>
        <div class="flex items-center space-x-2 text-gray-400">
          <div class="w-2 h-2 bg-current rounded-full {$isLoading ? 'animate-pulse text-emerald-400' : ''}"></div>
          <span class="text-sm">{$isLoading ? 'AI Thinking...' : 'Ready'}</span>
          <span class="text-sm">Messages: {$messages.length}</span>
        </div>
      </div>
    </div>

    <!-- Messages Container -->
    <div 
      bind:this={messagesContainer}
      class="flex-1 overflow-y-auto bg-slate-800/20 border-x border-slate-700/50 p-6 space-y-4"
    >
      {#if $messages.length === 0}
        <div class="text-center py-12">
          <div class="w-16 h-16 bg-gradient-to-r from-purple-500 to-pink-500 rounded-full flex items-center justify-center mx-auto mb-4">
            <svg class="w-8 h-8 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
            </svg>
          </div>
          <h3 class="text-xl font-semibold text-white mb-2">Test useChat Hook</h3>
          <p class="text-gray-400 text-sm">Send a message to test streaming with the useChat hook!</p>
        </div>
      {:else}
        <!-- Messages - This will update automatically during streaming! -->
        {#each $messages as message (message.id)}
          <div class="flex {message.role === 'user' ? 'justify-end' : 'justify-start'} mb-4">
            <div class="flex max-w-[80%] {message.role === 'user' ? 'flex-row-reverse' : 'flex-row'} items-start space-x-3">
              
              <!-- Avatar -->
              <div class="flex-shrink-0">
                {#if message.role === 'user'}
                  <div class="w-8 h-8 bg-gradient-to-r from-purple-500 to-pink-500 rounded-full flex items-center justify-center">
                    <span class="text-white text-sm font-bold">U</span>
                  </div>
                {:else}
                  <div class="w-8 h-8 bg-gradient-to-r from-emerald-500 to-teal-500 rounded-full flex items-center justify-center">
                    <span class="text-white text-sm font-bold">AI</span>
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
                  <div class="whitespace-pre-wrap">
                    {message.content}
                  </div>
                </div>
                
                <!-- Debug Info -->
                <div class="mt-1 text-xs text-gray-500 px-2">
                  ID: {message.id} | Length: {message.content.length}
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
            placeholder="Type your message to test streaming..."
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
        </div>
        
        <!-- Send Button -->
        <button
          type="submit"
          disabled={$isLoading || !$input.trim()}
          class="
            flex-shrink-0 w-12 h-12 bg-gradient-to-r from-purple-600 to-pink-600
            text-white rounded-xl flex items-center justify-center
            hover:from-purple-700 hover:to-pink-700
            focus:outline-none focus:ring-2 focus:ring-purple-500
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
      
      <!-- Test Instructions -->
      <div class="mt-3 p-3 bg-blue-500/10 border border-blue-500/20 rounded-lg">
        <p class="text-blue-300 text-sm">
          <strong>🧪 Test Instructions:</strong> Send a message and watch the AI response stream in real-time. 
          If this works, the issue is with your manual implementation. If it doesn't work, we have a deeper issue.
        </p>
      </div>
    </div>
  </div>
</div>
