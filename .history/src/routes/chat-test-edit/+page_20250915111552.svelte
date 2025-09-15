<script lang="ts">
  import { onMount } from 'svelte';
  
  // Test data to demonstrate the Edit and Regenerate functionality
  let messages = [
    {
      id: '1',
      role: 'user' as const,
      content: 'Hello, can you help me with JavaScript?'
    },
    {
      id: '2', 
      role: 'assistant' as const,
      content: 'Of course! I\'d be happy to help you with JavaScript. What specific aspect would you like to learn about?'
    }
  ];
  
  let messageBranches = new Map();
  let currentBranchIndex = new Map();
  let editingMessageId: string | null = null;
  let regeneratingMessageId: string | null = null;
  
  // Mock handlers for demonstration
  function handleEditMessage(messageId: string, newContent: string) {
    console.log('Edit message:', messageId, newContent);
    editingMessageId = messageId;
    // Simulate API call
    setTimeout(() => {
      messages = messages.map(msg => 
        msg.id === messageId ? { ...msg, content: newContent } : msg
      );
      editingMessageId = null;
    }, 1000);
  }
  
  function handleRegenerateMessage(messageId: string) {
    console.log('Regenerate message:', messageId);
    regeneratingMessageId = messageId;
    // Simulate API call
    setTimeout(() => {
      messages = messages.map(msg => 
        msg.id === messageId ? { ...msg, content: msg.content + ' (Regenerated response)' } : msg
      );
      regeneratingMessageId = null;
    }, 1000);
  }
  
  function handleBranchChange(messageId: string, branchIndex: number) {
    console.log('Branch change:', messageId, branchIndex);
    currentBranchIndex.set(messageId, branchIndex);
    currentBranchIndex = new Map(currentBranchIndex);
  }
  
  onMount(() => {
    // Add some test branches
    messageBranches.set('2', [
      { content: 'Of course! I\'d be happy to help you with JavaScript. What specific aspect would you like to learn about?' },
      { content: 'Absolutely! JavaScript is a great language to learn. Are you looking for help with basics, frameworks, or something specific?' }
    ]);
    currentBranchIndex.set('2', 0);
  });
</script>

<svelte:head>
  <title>Chat Edit/Regenerate Test - Auth App</title>
</svelte:head>

<div class="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 p-8">
  <div class="max-w-4xl mx-auto">
    <h1 class="text-3xl font-bold text-white mb-8 text-center">Chat Edit/Regenerate Test</h1>
    
    <div class="bg-slate-800/50 backdrop-blur-sm border border-slate-700/50 rounded-2xl p-6">
      <div class="space-y-6">
        {#each messages as message (message.id)}
          <div class="flex {message.role === 'user' ? 'justify-end' : 'justify-start'}">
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
                {#if messageBranches.has(message.id) && (messageBranches.get(message.id)?.length || 0) > 1}
                  {@const branches = messageBranches.get(message.id)}
                  {@const currentBranch = currentBranchIndex.get(message.id) || 0}
                  <div class="mb-2 flex items-center space-x-2 text-xs text-gray-400">
                    <button
                      on:click={() => handleBranchChange(message.id, Math.max(0, currentBranch - 1))}
                      disabled={currentBranch === 0}
                      class="p-1 rounded hover:bg-slate-700/50 disabled:opacity-50 disabled:cursor-not-allowed"
                      aria-label="Previous branch"
                    >
                      <svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
                      </svg>
                    </button>
                    <span>Branch {currentBranch + 1} of {branches?.length || 0}</span>
                    <button
                      on:click={() => handleBranchChange(message.id, Math.min((branches?.length || 1) - 1, currentBranch + 1))}
                      disabled={currentBranch === (branches?.length || 1) - 1}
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
                  <div class="prose prose-invert max-w-none">
                    {message.content}
                  </div>
                </div>
                
                <!-- Action Buttons -->
                <div class="mt-2 flex items-center space-x-2 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                  {#if message.role === 'user'}
                    <button
                      on:click={() => handleEditMessage(message.id, message.content + ' (edited)')}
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
      </div>
      
      <div class="mt-8 p-4 bg-blue-500/10 border border-blue-500/20 rounded-lg">
        <h3 class="text-blue-300 font-medium mb-2">Test Instructions:</h3>
        <ul class="text-blue-200 text-sm space-y-1">
          <li>• Hover over messages to see Edit/Regenerate buttons</li>
          <li>• Click "Edit" on user messages to modify them</li>
          <li>• Click "Regenerate" on assistant messages to get new responses</li>
          <li>• Use the branch navigation arrows to switch between different response versions</li>
        </ul>
      </div>
    </div>
  </div>
</div>
