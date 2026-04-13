import { useState } from 'react';
import { useAuth, useUser, SignedIn, SignedOut, SignInButton } from '@insforge/react';
import { Sidebar } from './components/Sidebar';
import { ChatArea } from './components/ChatArea';

function App() {
  const { isLoaded } = useAuth();
  const { user } = useUser();
  const [currentConversationId, setCurrentConversationId] = useState<string>('');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  if (!isLoaded) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-gray-50">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  const handleSelectConversation = (id: string) => {
    setCurrentConversationId(id);
    setSidebarOpen(false); // Auto-close sidebar on mobile after selecting
  };

  return (
    <>
      <SignedOut>
        <div className="flex h-screen w-screen items-center justify-center bg-gray-50 flex-col gap-6 px-4">
          <div className="text-center space-y-2">
            <h1 className="text-4xl font-bold text-gray-900 tracking-tight">AI Chat</h1>
            <p className="text-gray-500">Sign in to start chatting.</p>
          </div>
          <div className="bg-white p-8 rounded-2xl shadow-sm border border-gray-100 w-full max-w-sm">
            <SignInButton />
          </div>
        </div>
      </SignedOut>

      <SignedIn>
        <div className="flex h-screen w-screen overflow-hidden bg-gray-50 font-sans relative">
          {/* Mobile sidebar overlay */}
          {sidebarOpen && (
            <div
              className="fixed inset-0 bg-black/50 z-40 md:hidden"
              onClick={() => setSidebarOpen(false)}
            />
          )}

          <Sidebar
            currentConversationId={currentConversationId}
            onSelectConversation={handleSelectConversation}
            userId={user?.id || ''}
            mobileOpen={sidebarOpen}
            onClose={() => setSidebarOpen(false)}
          />
          <ChatArea
            conversationId={currentConversationId}
            onOpenSidebar={() => setSidebarOpen(true)}
          />
        </div>
      </SignedIn>
    </>
  );
}

export default App;
