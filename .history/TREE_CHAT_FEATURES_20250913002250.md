# Tree-Structured Chat Features

This document describes the new tree-structured chat functionality implemented for Assignment 3.

## Features Implemented

### 1. Edit and Regenerate Buttons

- **Edit Button**: Available on user messages
  - Click to edit the message content
  - Shows an inline textarea for editing
  - Saves changes and creates a new conversation branch
  - Calls `/api/chat/edit` endpoint

- **Regenerate Button**: Available on assistant messages
  - Click to regenerate the AI response
  - Creates a new conversation branch with alternative response
  - Calls `/api/chat/regenerate` endpoint

### 2. Branch Visualization

- **Branch Navigation**: When multiple branches exist for a message
  - Shows "Branch X of Y" indicator
  - Previous/Next arrow buttons to navigate between branches
  - Displays the selected branch content

- **Tree Structure**: Messages can have multiple children (branches)
  - Each edit/regenerate creates a new branch
  - Original conversation path is preserved
  - Users can switch between different versions

### 3. Database Schema

The tree structure is implemented using:
- `parentId` field in `chat_messages` table
- Messages with `parentId = null` are root messages
- Messages with `parentId` reference their parent message
- Multiple children can exist for the same parent

### 4. API Endpoints

- **POST `/api/chat/edit`**: Edit a user message and create new branch
- **POST `/api/chat/regenerate`**: Regenerate an assistant message and create new branch

### 5. UI Components

- **Enhanced ChatMessage.svelte**: 
  - Edit/Regenerate buttons with hover effects
  - Inline editing form
  - Branch navigation controls
  - Loading states for async operations

- **Updated SimpleChatContainer.svelte**:
  - Handles tree structure state
  - Manages branch navigation
  - Integrates with edit/regenerate APIs

- **Server-side Load Function**:
  - Fetches messages with tree structure
  - Returns serialized branch data
  - Handles authentication and authorization

## Usage

1. **Editing a Message**:
   - Hover over a user message
   - Click the "Edit" button
   - Modify the text in the textarea
   - Click "Save" to create a new branch

2. **Regenerating a Response**:
   - Hover over an assistant message
   - Click the "Regenerate" button
   - Wait for the new response to stream in

3. **Navigating Branches**:
   - When branches exist, use the arrow buttons
   - View different versions of the conversation
   - Switch between original and alternative responses

## Technical Implementation

### Database Functions
- `getChatMessagesWithTree()`: Fetches messages with tree structure
- `getMessageBranch()`: Gets specific branch of messages
- `saveChatMessage()`: Saves messages with optional parentId

### Frontend State Management
- `messageBranches`: Map of message ID to array of child messages
- `currentBranchIndex`: Map of message ID to currently selected branch
- `editingMessageId`/`regeneratingMessageId`: Track ongoing operations

### Error Handling
- Graceful fallbacks for API errors
- Loading states during operations
- User feedback for success/failure

## Future Enhancements

- Visual tree diagram showing conversation branches
- Branch comparison view
- Merge branches functionality
- Export specific branches
- Branch naming/labeling
