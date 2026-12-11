
import * as vscode from 'vscode';
import { ModelConfig } from '../models/modelTypes';

export class OpenCodeChatProvider
    implements vscode.LanguageModelChatProvider {

    private readonly onDidChangeEmitter =
        new vscode.EventEmitter<void>();

    readonly onDidChangeLanguageModelChatInformation =
        this.onDidChangeEmitter.event;

    constructor(
        private readonly context: vscode.ExtensionContext
    ) { }

    refresh(): void {
        this.onDidChangeEmitter.fire();
    }

    async provideLanguageModelChatInformation(
        _options: { silent: boolean },
        _token: vscode.CancellationToken
    ): Promise<vscode.LanguageModelChatInformation[]> {

        const models =
            this.context.globalState.get<ModelConfig[]>(
                'opencode.models',
                []
            );

        return models.map((model) => ({
            id: model.id,
            name: model.name,
            family: model.provider,
            version: '1.0.0',
            maxInputTokens: 8192,
            maxOutputTokens: 2048,
            detail: `${model.provider} · ${model.modelId}`,
            tooltip: `Connected through OpenCode AI (${model.provider})`,
            capabilities: {
                imageInput: false,
                toolCalling: false
            }
        }));
    }

    async provideLanguageModelChatResponse(
        _model: vscode.LanguageModelChatInformation,
        _messages: readonly vscode.LanguageModelChatRequestMessage[],
        _options: vscode.ProvideLanguageModelChatResponseOptions,
        _progress: vscode.Progress<vscode.LanguageModelResponsePart>,
        _token: vscode.CancellationToken
    ): Promise<void> {
        throw new Error(
            'Chat execution is not implemented yet. It will be added in the next step.'
        );
    }

    async provideTokenCount(
        _model: vscode.LanguageModelChatInformation,
        text: string | vscode.LanguageModelChatRequestMessage,
        _token: vscode.CancellationToken
    ): Promise<number> {
        const content = typeof text === 'string'
            ? text
            : text.content
                .filter(
                    (part): part is vscode.LanguageModelTextPart =>
                        part instanceof vscode.LanguageModelTextPart
                )
                .map((part) => part.value)
                .join('');

        return Math.ceil(content.length / 4);
    }

    dispose(): void {
        this.onDidChangeEmitter.dispose();
    }
}
