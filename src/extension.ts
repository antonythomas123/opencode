
import * as vscode from 'vscode';
import { testConnection } from './services/apiClient';
import { OpenCodeChatProvider } from './providers/openCode.provider';
import { ModelConfig } from './models/modelTypes';

export function activate(context: vscode.ExtensionContext) {
	console.log('OpenCode AI is now active!');

	// Register the OpenCode AI language model provider
	const chatProvider = new OpenCodeChatProvider(context);

	context.subscriptions.push(
		vscode.lm.registerLanguageModelChatProvider(
			'opencode',
			chatProvider
		),
		chatProvider
	);

	// Add Model command
	const addModelCommand = vscode.commands.registerCommand(
		'opencode.addModel',
		async () => {
			const name = await vscode.window.showInputBox({
				title: 'Add Model (1/5)',
				prompt: 'Enter a display name',
				placeHolder: 'Nemotron 3',
				ignoreFocusOut: true,
				validateInput: (value) =>
					value.trim()
						? undefined
						: 'Model name is required'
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
					value.trim()
						? undefined
						: 'Provider name is required'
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
					value.trim()
						? undefined
						: 'Model ID is required'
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
					value.trim()
						? undefined
						: 'API key is required'
			});

			if (apiKey === undefined) {
				return;
			}

			const normalizedBaseUrl = baseUrl.trim().replace(/\/+$/, '');
			const normalizedModelId = modelId.trim();

			// Retrieve existing models
			const existingModels =
				context.globalState.get<ModelConfig[]>(
					'opencode.models',
					[]
				);

			// Prevent duplicate models
			const duplicateModel = existingModels.find(
				(model) =>
					model.baseUrl.replace(/\/+$/, '').toLowerCase() ===
					normalizedBaseUrl.toLowerCase() &&
					model.modelId.toLowerCase() ===
					normalizedModelId.toLowerCase()
			);

			if (duplicateModel) {
				vscode.window.showWarningMessage(
					'This model is already registered in OpenCode AI.'
				);
				return;
			}

			// Create model configuration
			const id = `model-${Date.now()}`;
			const apiKeySecretId = `opencode.apiKey.${id}`;

			const modelConfig: ModelConfig = {
				id,
				name: name.trim(),
				provider: provider.trim(),
				baseUrl: normalizedBaseUrl,
				modelId: normalizedModelId,
				apiKeySecretId
			};

			let secretStored = false;

			try {
				// Step 1: Test API connection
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

				// Step 2: Securely store API key
				await context.secrets.store(
					apiKeySecretId,
					apiKey.trim()
				);

				secretStored = true;

				// Step 3: Save model configuration
				await context.globalState.update(
					'opencode.models',
					[...existingModels, modelConfig]
				);

				// Step 4: Refresh VS Code model picker
				chatProvider.refresh();

				vscode.window.showInformationMessage(
					`${modelConfig.name} connected and added successfully!`
				);

			} catch (error) {
				// Roll back stored secret if saving fails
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

	// Manage Models command
	const manageModelsCommand = vscode.commands.registerCommand(
		'opencode.manageModels',
		async () => {
			const models =
				context.globalState.get<ModelConfig[]>(
					'opencode.models',
					[]
				);

			if (models.length === 0) {
				vscode.window.showInformationMessage(
					'No models have been added yet.'
				);
				return;
			}

			const selectedModel = await vscode.window.showQuickPick(
				models.map((model) => ({
					label: model.name,
					description: `${model.provider} · ${model.modelId}`,
					detail: model.baseUrl,
					model
				})),
				{
					title: 'Manage OpenCode AI Models',
					placeHolder: 'Select a model to remove'
				}
			);

			if (!selectedModel) {
				return;
			}

			const confirmation =
				await vscode.window.showWarningMessage(
					`Remove ${selectedModel.model.name} from OpenCode AI?`,
					{ modal: true },
					'Remove'
				);

			if (confirmation !== 'Remove') {
				return;
			}

			const updatedModels = models.filter(
				(model) => model.id !== selectedModel.model.id
			);

			try {
				// Remove model configuration
				await context.globalState.update(
					'opencode.models',
					updatedModels
				);

				// Delete associated API key
				await context.secrets.delete(
					selectedModel.model.apiKeySecretId
				);

				// Refresh VS Code model picker
				chatProvider.refresh();

				vscode.window.showInformationMessage(
					`${selectedModel.model.name} removed successfully.`
				);

			} catch (error) {
				const message = error instanceof Error
					? error.message
					: 'Unknown error';

				vscode.window.showErrorMessage(
					`Unable to remove model: ${message}`
				);
			}
		}
	);

	context.subscriptions.push(
		addModelCommand,
		manageModelsCommand
	);
}

export function deactivate() { }
