import { createClient } from 'npm:@insforge/sdk';

// Helper function to convert Blob to Base64
async function blobToBase64(blob: Blob): Promise<string> {
    const arrayBuffer = await blob.arrayBuffer();
    const uint8Array = new Uint8Array(arrayBuffer);

    const CHUNK_SIZE = 8192;
    let binary = '';
    for (let i = 0; i < uint8Array.length; i += CHUNK_SIZE) {
        const chunk = uint8Array.slice(i, i + CHUNK_SIZE);
        binary += String.fromCharCode.apply(null, chunk as unknown as number[]);
    }

    return btoa(binary);
}

export default async function (req: Request): Promise<Response> {
    const corsHeaders = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    };

    if (req.method === 'OPTIONS') {
        return new Response(null, { status: 204, headers: corsHeaders });
    }

    try {
        // Use anonKey for DB/Storage/AI operations
        const anonKey = Deno.env.get('ANON_KEY') || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3OC0xMjM0LTU2NzgtOTBhYi1jZGVmMTIzNDU2NzgiLCJlbWFpbCI6ImFub25AaW5zZm9yZ2UuY29tIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzIyMjA3NTZ9.T0-36Xz5mPUUTM5uTpvSPzOQBgbnnVLTmPKcLaZAtmY';

        const client = createClient({
            baseUrl: Deno.env.get('INSFORGE_BASE_URL'),
            anonKey,
        });

        // Parse Request
        const body = await req.json();
        const { conversation_id, content, attachments } = body;

        if (!conversation_id || (!content && !attachments?.length)) {
            return new Response(
                JSON.stringify({ error: 'Missing conversation_id or content/attachments' }),
                { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
        }

        // Save User Message (with attachments metadata)
        await client.database.from('messages').insert([
            {
                conversation_id,
                role: 'user',
                content: content || '',
                attachments: attachments || null,
            },
        ]);

        // Get Last 10 Messages for context
        const { data: historyData } = await client.database
            .from('messages')
            .select('role, content, attachments')
            .eq('conversation_id', conversation_id)
            .order('created_at', { ascending: true })
            .limit(10);

        const sortedHistory = historyData || [];

        // Build AI messages with attachment support
        const messages = await Promise.all(
            sortedHistory.map(async (msg) => {
                // If the message has attachments, build multi-part content
                if (msg.attachments && Array.isArray(msg.attachments) && msg.attachments.length > 0) {
                    const parts: any[] = [];

                    if (msg.content) {
                        parts.push({ type: 'text', text: msg.content });
                    }

                    for (const attachment of msg.attachments) {
                        try {
                            const { data: blob, error: downloadError } = await client.storage
                                .from('chat-files')
                                .download(attachment.key);

                            if (downloadError || !blob) {
                                console.error(`Failed to download ${attachment.key}:`, downloadError);
                                continue;
                            }

                            const base64Data = await blobToBase64(blob);

                            if (attachment.mimeType?.startsWith('image/')) {
                                parts.push({
                                    type: 'image_url',
                                    image_url: {
                                        url: `data:${attachment.mimeType};base64,${base64Data}`,
                                    },
                                });
                            } else {
                                // For non-image files, include as text context
                                parts.push({
                                    type: 'text',
                                    text: `[Attached file: ${attachment.filename}]\n${atob(base64Data)}`,
                                });
                            }
                        } catch (err) {
                            console.error(`Error processing attachment ${attachment.key}:`, err);
                        }
                    }

                    // If we only have text parts, flatten to string
                    if (parts.length === 1 && parts[0].type === 'text') {
                        return { role: msg.role, content: parts[0].text };
                    }

                    return { role: msg.role, content: parts.length > 0 ? parts : msg.content || '' };
                }

                return { role: msg.role, content: msg.content || '' };
            })
        );

        // Call AI using InsForge's built-in AI
        const stream = await client.ai.chat.completions.create({
            model: 'google/gemini-2.5-flash-lite',
            messages,
            stream: true,
        });

        // Stream response back to client
        const encoder = new TextEncoder();
        let fullAssistantResponse = '';

        const readableStream = new ReadableStream({
            async start(controller) {
                try {
                    for await (const chunk of stream) {
                        const token = chunk.choices?.[0]?.delta?.content || '';
                        if (token) {
                            fullAssistantResponse += token;
                            controller.enqueue(encoder.encode(token));
                        }
                    }

                    controller.close();

                    // Save Assistant Response
                    if (fullAssistantResponse) {
                        await client.database.from('messages').insert([
                            {
                                conversation_id,
                                role: 'assistant',
                                content: fullAssistantResponse,
                            },
                        ]);
                    }

                } catch (err) {
                    console.error('Stream error:', err);
                    controller.error(err);
                }
            },
        });

        return new Response(readableStream, {
            headers: {
                ...corsHeaders,
                'Content-Type': 'text/plain',
                'Cache-Control': 'no-cache',
            },
        });

    } catch (error: any) {
        console.error('Edge Function Error:', error);
        return new Response(
            JSON.stringify({ error: error.message || 'Internal Server Error' }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
    }
}