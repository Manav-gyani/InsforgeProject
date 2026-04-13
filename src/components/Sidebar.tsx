import { useState, useEffect } from 'react';
import { insforge } from '../lib/insforge';
import { PlusCircle, MessageSquare, Trash2, LogOut, X } from 'lucide-react';
import { useAuth } from '@insforge/react';

interface Conversation {
    id: string;
    title: string;
    created_at: string;
}

interface SidebarProps {
    currentConversationId: string | null;
    onSelectConversation: (id: string) => void;
    userId: string;
    mobileOpen?: boolean;
    onClose?: () => void;
}

export function Sidebar({ currentConversationId, onSelectConversation, userId, mobileOpen, onClose }: SidebarProps) {
    const [conversations, setConversations] = useState<Conversation[]>([]);
    const { signOut } = useAuth();

    const fetchConversations = async () => {
        const { data, error } = await insforge.database
            .from('conversations')
            .select('*')
            .eq('user_id', userId)
            .order('created_at', { ascending: false });

        if (!error && data) {
            setConversations(data as Conversation[]);
        }
    };

    useEffect(() => {
        fetchConversations();
    }, [userId]);

    const createNewChat = async () => {
        try {
            const { data, error } = await insforge.database
                .from('conversations')
                .insert([{
                    user_id: userId,
                    title: 'New Conversation'
                }])
                .select()
                .single();

            if (error) {
                console.error("Creation error:", error);
                alert(`Could not create chat: ${error.message || 'Unknown error'}`);
                return;
            }

            if (data) {
                setConversations([data as Conversation, ...conversations]);
                onSelectConversation(data.id);
            }
        } catch (err) {
            console.error("Unknown creation error:", err);
            alert("Failed to create conversation. Please try again.");
        }
    };

    const deleteChat = async (e: React.MouseEvent, id: string) => {
        e.stopPropagation();
        await insforge.database.from('conversations').delete().eq('id', id);

        setConversations(conversations.filter(c => c.id !== id));
        if (currentConversationId === id) {
            onSelectConversation('');
        }
    };

    return (
        <>
            {/* Desktop sidebar — always visible on md+ */}
            <div className="hidden md:flex w-64 h-screen bg-gray-900 text-white flex-col shrink-0">
                <SidebarContent
                    conversations={conversations}
                    currentConversationId={currentConversationId}
                    onSelectConversation={onSelectConversation}
                    createNewChat={createNewChat}
                    deleteChat={deleteChat}
                    signOut={signOut}
                />
            </div>

            {/* Mobile sidebar — slide-in overlay */}
            <div
                className={`fixed inset-y-0 left-0 z-50 w-72 bg-gray-900 text-white flex flex-col transform transition-transform duration-300 ease-in-out md:hidden ${mobileOpen ? 'translate-x-0' : '-translate-x-full'
                    }`}
            >
                <div className="flex items-center justify-between p-4 border-b border-gray-800">
                    <span className="font-semibold text-lg">Chats</span>
                    <button onClick={onClose} className="p-1 hover:bg-gray-800 rounded-md transition-colors">
                        <X size={20} />
                    </button>
                </div>
                <SidebarContent
                    conversations={conversations}
                    currentConversationId={currentConversationId}
                    onSelectConversation={onSelectConversation}
                    createNewChat={createNewChat}
                    deleteChat={deleteChat}
                    signOut={signOut}
                />
            </div>
        </>
    );
}

// Extracted shared content to avoid duplication
function SidebarContent({
    conversations,
    currentConversationId,
    onSelectConversation,
    createNewChat,
    deleteChat,
    signOut,
}: {
    conversations: Conversation[];
    currentConversationId: string | null;
    onSelectConversation: (id: string) => void;
    createNewChat: () => void;
    deleteChat: (e: React.MouseEvent, id: string) => void;
    signOut: () => void;
}) {
    return (
        <>
            <div className="p-4 flex-1 overflow-y-auto">
                <button
                    onClick={createNewChat}
                    className="w-full flex items-center gap-2 p-3 mb-4 rounded-md border border-gray-700 hover:bg-gray-800 transition-colors"
                >
                    <PlusCircle size={20} />
                    <span>New chat</span>
                </button>

                <div className="space-y-2">
                    {conversations.map((conv) => (
                        <div
                            key={conv.id}
                            onClick={() => onSelectConversation(conv.id)}
                            className={`flex items-center justify-between p-3 rounded-md cursor-pointer group transition-colors ${currentConversationId === conv.id ? 'bg-gray-800' : 'hover:bg-gray-800'
                                }`}
                        >
                            <div className="flex items-center gap-2 overflow-hidden whitespace-nowrap">
                                <MessageSquare size={18} className="text-gray-400 shrink-0" />
                                <span className="truncate text-sm">{conv.title}</span>
                            </div>
                            <button
                                onClick={(e) => deleteChat(e, conv.id)}
                                className="opacity-0 group-hover:opacity-100 text-gray-400 hover:text-red-400 transition-opacity"
                            >
                                <Trash2 size={16} />
                            </button>
                        </div>
                    ))}
                </div>
            </div>

            <div className="p-4 border-t border-gray-800">
                <button
                    onClick={() => signOut()}
                    className="w-full flex items-center gap-2 p-3 text-sm rounded-md hover:bg-gray-800 transition-colors"
                >
                    <LogOut size={18} />
                    <span>Log out</span>
                </button>
            </div>
        </>
    );
}
