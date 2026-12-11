
export interface ChatApiConfig {
    baseUrl: string;
    modelId: string;
}

interface ChatCompletionResponse {
    choices?: {
        message?: {
            content?: string;
        };
    }[];
}

export async function testConnection(
    config: ChatApiConfig,
    apiKey: string
): Promise<void> {
    const controller = new AbortController();

    const timeoutId = setTimeout(() => {
        controller.abort();
    }, 15000);

    try {
        const response = await fetch(
            `${config.baseUrl}/chat/completions`,
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${apiKey}`
                },
                body: JSON.stringify({
                    model: config.modelId,
                    messages: [
                        {
                            role: 'user',
                            content: 'Reply with: Connection successful'
                        }
                    ],
                    stream: false
                }),
                signal: controller.signal
            }
        );

        if (!response.ok) {
            const errorBody = await response.text();

            throw new Error(
                `API request failed (${response.status}): ${errorBody.slice(0, 500)}`
            );
        }

        const result = await response.json() as ChatCompletionResponse;
        
        if (!result.choices?.[0]?.message?.content) {
            throw new Error('The API returned an unexpected response.');
        }
    } catch (error) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Connection timed out after 15 seconds.');
        }

        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
}
