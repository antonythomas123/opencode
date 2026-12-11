
import * as vscode from 'vscode';
import { testConnection } from './services/apiClient';

interface ModelConfig {
	id: string;
	name: string;
	provider: string;
	baseUrl: string;
	modelId: string;
	apiKeySecretId: string;
}

export function activate(context: vscode.ExtensionContext) {
	console.log('OpenCode AI is now active!');

	const addModelCommand = vscode.commands.registerCommand(
		'opencode.addModel',
		async () => {
			const name = await vscode.window.showInputBox({
				title: 'Add Model (1/5)',
				prompt: 'Enter a display name',
				placeHolder: 'Nemotron 3',
				ignoreFocusOut: true,
				validateInput: (value) =>
					value.trim() ? undefined : 'Model name is required'
			});

			if (name === undefined) {
				return;
			}

			const provider = await vscode.window.showInputBox({
				title: 'Add Model (2/5)',
				prompt: 'Enter the provider name',
				placeHolder: 'NVIDIA',
				ignoreFocusOut: true,
				validateInput: (value) =>
					value.trim() ? undefined : 'Provider name is required'
			});

			if (provider === undefined) {
				return;
			}

			const baseUrl = await vscode.window.showInputBox({
				title: 'Add Model (3/5)',
				prompt: 'Enter the API base URL',
				placeHolder: 'https://api.example.com/v1',
				ignoreFocusOut: true,
				validateInput: (value) => {
					try {
						const url = new URL(value);

						if (
							url.protocol !== 'https:' &&
							url.hostname !== 'localhost' &&
							url.hostname !== '127.0.0.1'
						) {
							return 'Use HTTPS, except for local endpoints';
						}

						return undefined;
					} catch {
						return 'Enter a valid URL';
					}
				}
			});

			if (baseUrl === undefined) {
				return;
			}

			const modelId = await vscode.window.showInputBox({
				title: 'Add Model (4/5)',
				prompt: 'Enter the exact model ID provided by your API host',
				placeHolder: 'nvidia/nemotron-model',
				ignoreFocusOut: true,
				validateInput: (value) =>
					value.trim() ? undefined : 'Model ID is required'
			});

			if (modelId === undefined) {
				return;
			}

			const apiKey = await vscode.window.showInputBox({
				title: 'Add Model (5/5)',
				prompt: 'Enter your API key',
				password: true,
				ignoreFocusOut: true,
				validateInput: (value) =>
					value.trim() ? undefined : 'API key is required'
			});

			if (apiKey === undefined) {
				return;
			}

			const normalizedBaseUrl = baseUrl.trim().replace(/\/+$/, '');

			const id = `model-${Date.now()}`;
			const apiKeySecretId = `opencode.apiKey.${id}`;

			const modelConfig: ModelConfig = {
				id,
				name: name.trim(),
				provider: provider.trim(),
				baseUrl: normalizedBaseUrl,
				modelId: modelId.trim(),
				apiKeySecretId
			};

			let secretStored = false;

			try {
				// Step 1: Test the API connection
				await vscode.window.withProgress(
					{
						location: vscode.ProgressLocation.Notification,
						title: `Testing connection to ${modelConfig.name}...`,
						cancellable: false
					},
					async () => {
						await testConnection(
							{
								baseUrl: modelConfig.baseUrl,
								modelId: modelConfig.modelId
							},
							apiKey.trim()
						);
					}
				);

				// Step 2: Save the API key securely
				await context.secrets.store(
					apiKeySecretId,
					apiKey.trim()
				);

				secretStored = true;

				// Step 3: Save model configuration
				const existingModels =
					context.globalState.get<ModelConfig[]>(
						'opencode.models',
						[]
					);

				await context.globalState.update(
					'opencode.models',
					[...existingModels, modelConfig]
				);

				vscode.window.showInformationMessage(
					`${modelConfig.name} connected and added successfully!`
				);
			} catch (error) {
				if (secretStored) {
					await context.secrets.delete(apiKeySecretId);
				}

				const message = error instanceof Error
					? error.message
					: 'Unknown connection error';

				vscode.window.showErrorMessage(
					`Unable to add ${modelConfig.name}: ${message}`
				);
			}
		}
	);

	context.subscriptions.push(addModelCommand);
}

export function deactivate() { }
