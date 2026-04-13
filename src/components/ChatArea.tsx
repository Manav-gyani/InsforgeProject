import { useState, useEffect, useRef } from 'react';
import { insforge } from '../lib/insforge';
import { FileUp, Send, Loader2, Menu } from 'lucide-react';

interface Attachment {
    key: string;
    mimeType: string;
    filename: string;
}

interface Message {
    id: string;
    role: 'user' | 'assistant';
    content: string;
    attachments?: Attachment[];
    created_at: string;
}

interface ChatAreaProps {
    conversationId: string;
    onOpenSidebar?: () => void;
}

export function ChatArea({ conversationId, onOpenSidebar }: ChatAreaProps) {
    const [messages, setMessages] = useState<Message[]>([]);
    const [input, setInput] = useState('');
    const [file, setFile] = useState<File | null>(null);
    const [isUploading, setIsUploading] = useState(false);
    const [streamingResponse, setStreamingResponse] = useState('');

    const messagesEndRef = useRef<HTMLDivElement>(null);

    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    };

    useEffect(() => {
        scrollToBottom();
    }, [messages, streamingResponse]);

    useEffect(() => {
        if (!conversationId) return;

        const fetchMessages = async () => {
            const { data, error } = await insforge.database
                .from('messages')
                .select('*')
                .eq('conversation_id', conversationId)
                .order('created_at', { ascending: true });

            if (!error && data) {
                setMessages(data as Message[]);
            }
        };

        fetchMessages();
        setStreamingResponse('');
    }, [conversationId]);

    const handleFileUpload = async (uploadFile: File): Promise<Attachment | null> => {
        setIsUploading(true);
        try {
            const { data, error } = await insforge.storage
                .from('chat-files')
                .uploadAuto(uploadFile);

            if (error) throw error;
            if (!data) throw new Error('Upload returned no data');

            return {
                key: data.key,
                mimeType: uploadFile.type || data.mimeType || 'application/octet-stream',
                filename: uploadFile.name
            };
        } catch (err) {
            console.error("Upload error", err);
            return null;
        } finally {
            setIsUploading(false);
        }
    };

    const sendMessage = async (e: React.FormEvent) => {
        e.preventDefault();
        if ((!input.trim() && !file) || isUploading) return;

        const attachments: Attachment[] = [];
        if (file) {
            const attachmentData = await handleFileUpload(file);
            if (!attachmentData) return;
            attachments.push(attachmentData);
        }

        const userContent = input.trim();

        const newUserMsg: Message = {
            id: crypto.randomUUID(),
            role: 'user',
            content: userContent,
            attachments: attachments.length > 0 ? attachments : undefined,
            created_at: new Date().toISOString()
        };

        setMessages((prev) => [...prev, newUserMsg]);
        setInput('');
        setFile(null);
        setStreamingResponse('');

        try {
            // SDK automatically includes auth token for logged-in users
            const response = await insforge.functions.invoke('ai-chat', {
                body: {
                    conversation_id: conversationId,
                    content: userContent,
                    attachments: attachments.length > 0 ? attachments : undefined,
                },
            });

            if (response.error) {
                console.error("Function error:", response.error);
                setStreamingResponse("Something went wrong.");
                return;
            }

            // Handle different response types from SDK
            const responseData = response.data;
            let fullResponse = '';

            if (responseData instanceof ReadableStream) {
                // Streaming response
                const reader = responseData.getReader();
                const decoder = new TextDecoder();

                while (true) {
                    const { done, value } = await reader.read();
                    if (done) break;

                    const chunk = decoder.decode(value);
                    fullResponse += chunk;
                    setStreamingResponse(fullResponse);
                }
            } else if (responseData instanceof Blob) {
                // Blob response — read as text
                fullResponse = await responseData.text();
                setStreamingResponse(fullResponse);
            } else if (typeof responseData === 'string') {
                // Plain string response
                fullResponse = responseData;
                setStreamingResponse(fullResponse);
            } else if (responseData) {
                // JSON object response
                fullResponse = typeof responseData === 'object'
                    ? JSON.stringify(responseData)
                    : String(responseData);
                setStreamingResponse(fullResponse);
            }

            if (fullResponse) {
                setMessages((prev) => [
                    ...prev,
                    {
                        id: crypto.randomUUID(),
                        role: 'assistant',
                        content: fullResponse,
                        created_at: new Date().toISOString()
                    }
                ]);
                setStreamingResponse('');
            }

        } catch (err) {
            console.error('Fetch error:', err);
            setStreamingResponse("Connection failed. Please try again.");
        }
    };

    if (!conversationId) {
        return (
            <div className="flex-1 flex flex-col items-center justify-center bg-white text-gray-500 p-4">
                {onOpenSidebar && (
                    <button
                        onClick={onOpenSidebar}
                        className="mb-4 p-2 rounded-lg bg-gray-100 hover:bg-gray-200 transition-colors md:hidden"
                    >
                        <Menu size={24} className="text-gray-600" />
                    </button>
                )}
                <span className="text-center">Select a conversation or start a new chat</span>
            </div>
        );
    }

    return (
        <div className="flex-1 flex flex-col bg-white h-screen min-w-0">
            <div className="h-14 border-b flex items-center px-3 sm:px-4 bg-white sticky top-0 z-10 gap-3">
                {onOpenSidebar && (
                    <button
                        onClick={onOpenSidebar}
                        className="p-1.5 rounded-lg hover:bg-gray-100 transition-colors md:hidden"
                    >
                        <Menu size={22} className="text-gray-600" />
                    </button>
                )}
                <span className="font-semibold text-gray-800">Chat Session</span>
            </div>

            <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-4 sm:space-y-6 scrollbar-hide">
                {messages.map((msg) => (
                    <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                        <div className={`max-w-[85%] sm:max-w-[80%] rounded-2xl p-3 sm:p-4 text-sm sm:text-base ${msg.role === 'user'
                            ? 'bg-blue-600 text-white rounded-br-none'
                            : 'bg-gray-100 text-gray-800 rounded-bl-none'
                            }`}>
                            {msg.attachments?.map((att, i) => (
                                <div key={i} className="mb-2 text-xs opacity-80 flex items-center gap-1 bg-black/10 w-fit px-2 py-1 rounded">
                                    <FileUp size={12} /> {att.filename}
                                </div>
                            ))}
                            <div className="whitespace-pre-wrap">{msg.content}</div>
                        </div>
                    </div>
                ))}

                {streamingResponse && (
                    <div className="flex justify-start">
                        <div className="max-w-[85%] sm:max-w-[80%] rounded-2xl p-3 sm:p-4 bg-gray-100 text-gray-800 rounded-bl-none text-sm sm:text-base">
                            <div className="whitespace-pre-wrap">{streamingResponse}</div>
                            <span className="inline-block w-2 h-4 ml-1 bg-gray-400 animate-pulse"></span>
                        </div>
                    </div>
                )}
                <div ref={messagesEndRef} />
            </div>

            <div className="p-2 sm:p-4 bg-white border-t">
                <form onSubmit={sendMessage} className="max-w-4xl mx-auto flex flex-col gap-2 relative">
                    {file && (
                        <div className="absolute -top-10 left-0 bg-blue-50 text-blue-700 text-xs px-3 py-1.5 rounded-full flex items-center gap-2 border border-blue-200 shadow-sm">
                            <FileUp size={12} />
                            <span className="truncate max-w-[200px]">{file.name}</span>
                            <button
                                type="button"
                                onClick={() => setFile(null)}
                                className="hover:text-red-500 font-bold"
                            >
                                ×
                            </button>
                        </div>
                    )}
                    <div className="flex items-center bg-gray-50 border rounded-xl overflow-hidden shadow-sm focus-within:ring-2 focus-within:ring-blue-500 transition-all">
                        <label className="p-3 text-gray-400 hover:text-gray-600 cursor-pointer">
                            <FileUp size={20} />
                            <input
                                type="file"
                                className="hidden"
                                onChange={(e) => setFile(e.target.files?.[0] || null)}
                            />
                        </label>

                        <input
                            type="text"
                            value={input}
                            onChange={(e) => setInput(e.target.value)}
                            placeholder="Message AI..."
                            className="flex-1 bg-transparent p-3 outline-none text-gray-700"
                            disabled={isUploading}
                        />

                        <button
                            type="submit"
                            disabled={isUploading || (!input.trim() && !file)}
                            className="p-3 text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 m-1 rounded-lg"
                        >
                            {isUploading ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
                        </button>
                    </div>

                    <div className="text-center text-xs text-gray-400 mt-1">
                        AI can make mistakes. Verify important information.
                    </div>
                </form>
            </div>
        </div>
    );
}