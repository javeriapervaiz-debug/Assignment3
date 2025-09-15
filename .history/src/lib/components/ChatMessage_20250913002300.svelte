<script lang="ts">
  import type { CoreMessage } from 'ai';
  
  export let message: CoreMessage;
  export let isLoading: boolean = false;
  export let onEdit: ((messageId: string, newContent: string) => void) | null = null;
  export let onRegenerate: ((messageId: string) => void) | null = null;
  export let isEditing: boolean = false;
  export let isRegenerating: boolean = false;
  export let currentBranch: number = 0;
  export let totalBranches: number = 1;
  export let onBranchChange: ((branchIndex: number) => void) | null = null;
  
  let editContent = '';
  let showEditForm = false;
  
  $: isUser = message.role === 'user';
  $: isAssistant = message.role === 'assistant';
  $: hasBranches = totalBranches > 1;
  
  function handleEdit() {
    editContent = typeof message.content === 'string' ? message.content : '';
    showEditForm = true;
  }
  
  function handleCancelEdit() {
    showEditForm = false;
    editContent = '';
  }
  
  function handleSaveEdit() {
    if (onEdit && editContent.trim() && 'id' in message && typeof message.id === 'string') {
      onEdit(message.id, editContent.trim());
      showEditForm = false;
      editContent = '';
    }
  }
  
  function handleRegenerate() {
    if (onRegenerate && 'id' in message && typeof message.id === 'string') {
      onRegenerate(message.id);
    }
  }
  
  function handleBranchChange(direction: 'prev' | 'next') {
    if (onBranchChange) {
      const newIndex = direction === 'prev' 
        ? Math.max(0, currentBranch - 1)
        : Math.min(totalBranches - 1, currentBranch + 1);
      onBranchChange(newIndex);
    }
  }
</script>

<div class="flex {isUser ? 'justify-end' : 'justify-start'} mb-6">
  <div class="flex max-w-[80%] {isUser ? 'flex-row-reverse' : 'flex-row'} items-start space-x-3">
    <!-- Avatar -->
    <div class="flex-shrink-0">
      {#if isUser}
        <div class="w-8 h-8 bg-gradient-to-r from-purple-500 to-pink-500 rounded-full flex items-center justify-center">
          <svg class="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
          </svg>
        </div>
      {:else if isAssistant}
        <div class="w-8 h-8 bg-gradient-to-r from-emerald-500 to-teal-500 rounded-full flex items-center justify-center">
          <svg class="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
          </svg>
        </div>
      {/if}
    </div>
    
    <!-- Message Content -->
    <div class="flex flex-col {isUser ? 'items-end' : 'items-start'} w-full">
      <!-- Branch Navigation (if multiple branches exist) -->
      {#if hasBranches}
        <div class="mb-2 flex items-center space-x-2 text-xs text-gray-400">
          <button
            on:click={() => handleBranchChange('prev')}
            disabled={currentBranch === 0}
            class="p-1 rounded hover:bg-slate-700/50 disabled:opacity-50 disabled:cursor-not-allowed"
            aria-label="Previous branch"
          >
            <svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <span>Branch {currentBranch + 1} of {totalBranches}</span>
          <button
            on:click={() => handleBranchChange('next')}
            disabled={currentBranch === totalBranches - 1}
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
        {isUser 
          ? 'bg-gradient-to-r from-purple-600 to-pink-600 text-white' 
          : 'bg-slate-800/50 border border-slate-700/50 text-gray-100'
        }
        {isLoading ? 'animate-pulse' : ''}
      ">
        {#if showEditForm && isUser}
          <!-- Edit Form -->
          <div class="space-y-3">
            <textarea
              bind:value={editContent}
              class="w-full p-3 bg-slate-700/50 border border-slate-600 rounded-lg text-white placeholder-gray-400 resize-none focus:outline-none focus:ring-2 focus:ring-purple-500"
              placeholder="Edit your message..."
              rows="3"
            ></textarea>
            <div class="flex justify-end space-x-2">
              <button
                on:click={handleCancelEdit}
                class="px-3 py-1 text-sm bg-slate-600 hover:bg-slate-500 text-gray-300 rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                on:click={handleSaveEdit}
                disabled={!editContent.trim() || isEditing}
                class="px-3 py-1 text-sm bg-purple-600 hover:bg-purple-500 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg transition-colors"
              >
                {isEditing ? 'Saving...' : 'Save'}
              </button>
            </div>
          </div>
        {:else if isLoading && isAssistant}
          <div class="flex items-center space-x-2">
            <div class="flex space-x-1">
              <div class="w-2 h-2 bg-emerald-400 rounded-full animate-bounce"></div>
              <div class="w-2 h-2 bg-emerald-400 rounded-full animate-bounce" style="animation-delay: 0.1s"></div>
              <div class="w-2 h-2 bg-emerald-400 rounded-full animate-bounce" style="animation-delay: 0.2s"></div>
            </div>
            <span class="text-sm text-gray-400">AI is thinking...</span>
          </div>
        {:else}
          <div class="prose prose-invert max-w-none">
            {@html typeof message.content === 'string' ? message.content : ''}
          </div>
        {/if}
      </div>
      
      <!-- Action Buttons -->
      <div class="mt-2 flex items-center space-x-2 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
        {#if isUser && onEdit && !showEditForm}
          <button
            on:click={handleEdit}
            disabled={isEditing}
            class="flex items-center space-x-1 px-2 py-1 text-xs bg-slate-700/50 hover:bg-slate-600/50 text-gray-300 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
            </svg>
            <span>Edit</span>
          </button>
        {/if}
        
        {#if isAssistant && onRegenerate}
          <button
            on:click={handleRegenerate}
            disabled={isRegenerating}
            class="flex items-center space-x-1 px-2 py-1 text-xs bg-slate-700/50 hover:bg-slate-600/50 text-gray-300 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            <span>{isRegenerating ? 'Regenerating...' : 'Regenerate'}</span>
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
