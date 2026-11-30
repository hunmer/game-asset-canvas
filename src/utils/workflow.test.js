import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

import Babel from '@babel/standalone';

function loadWorkflowModule() {
  const source = fs.readFileSync(new URL('./workflow.js', import.meta.url), 'utf8');
  const { code } = Babel.transform(source, {
    plugins: ['transform-modules-commonjs'],
    sourceType: 'module',
  });
  const exports = {};
  const localRequire = (id) => {
    if (id === './constants') {
      return { BUILTIN_PLUGIN: '@flow-spaces/builtin', EXEC_TOOL: 'execute_workflow_sync' };
    }
    if (id === './image-ops/cdn') return { getImageCompression: async () => null };
    if (id === './workflow-inputs') return { fillWorkflowSelectDefaults: async (_workflowId, input) => input };
    throw new Error(`Unexpected import: ${id}`);
  };
  new Function('exports', 'require', code)(exports, localRequire);
  return exports;
}

test('runWorkflow rejects failed executions before extracting stale input images', async () => {
  const { runWorkflow } = loadWorkflowModule();
  const previousWindow = globalThis.window;
  globalThis.window = {
    AgentSpaces: {
      callPluginTool: async () => ({
        success: true,
        result: {
          status: 'error',
          timedOut: false,
          steps: [
            {
              nodeType: 'start',
              status: 'completed',
              output: { images: ['/static/uploads/composite.png'] },
            },
            {
              nodeType: 'upload',
              status: 'error',
              error: 'upload failed',
            },
          ],
        },
      }),
    },
  };

  try {
    await assert.rejects(
      runWorkflow('edit-image', { images: ['/static/uploads/composite.png'] }),
      /upload failed/,
    );
  } finally {
    globalThis.window = previousWindow;
  }
});

test('generateVideo persists a signed URL without a filename through the host upload', async (t) => {
  const { generateVideo } = loadWorkflowModule();
  const onlineUrl = 'https://cdn.example.com/render?signature=abc';
  const localUrl = '/static/uploads/generated-video-123.webm';
  const bytes = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]);
  const proxyUrl = '/api/mini-apps/canvas/proxy-image';
  const previousWindow = globalThis.window;
  let resultUrl = onlineUrl;
  globalThis.window = {
    location: { origin: 'http://localhost:3000' },
    AgentSpaces: {
      callPluginTool: async () => ({
        status: 'completed',
        steps: [{ nodeType: 'end', status: 'completed', output: { result: { data: { videoUrl: resultUrl } } } }],
      }),
      proxyImageUrl: t.mock.fn(() => proxyUrl),
      uploadFile: t.mock.fn(async () => ({ url: localUrl })),
    },
  };
  const host = globalThis.window.AgentSpaces;
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => new Response(bytes, {
    headers: { 'content-type': 'video/webm' },
  }));

  try {
    assert.deepEqual(await generateVideo('video-workflow', {}), { url: `http://localhost:3000${localUrl}` });
    assert.equal(host.proxyImageUrl.mock.calls[0].arguments[0], onlineUrl);
    assert.equal(fetchMock.mock.calls[0].arguments[0], proxyUrl);
    const file = host.uploadFile.mock.calls[0].arguments[0];
    assert.equal(file.name, 'generated-video.webm');
    assert.equal(file.type, 'video/webm');
    assert.deepEqual(new Uint8Array(await file.arrayBuffer()), bytes);

    resultUrl = localUrl;
    assert.deepEqual(await generateVideo('video-workflow', {}), { url: `http://localhost:3000${localUrl}` });
    assert.equal(host.uploadFile.mock.callCount(), 1);
    assert.equal(fetchMock.mock.callCount(), 1);
  } finally {
    globalThis.window = previousWindow;
  }
});

test('generateImages normalizes relative input images before workflow execution', async () => {
  const { generateImages } = loadWorkflowModule();
  const previousWindow = globalThis.window;
  let receivedArgs;
  let thumbnailArgs;
  globalThis.window = {
    location: { origin: 'http://localhost:3000' },
    AgentSpaces: {
      downloadImage: async (url) => ({ httpUrl: url }),
      generateThumbnail: async (args) => {
        thumbnailArgs = args;
        return { httpUrl: '/api/thumb.jpg' };
      },
      callPluginTool: async (_plugin, _tool, args) => {
        receivedArgs = args;
        return {
          success: true,
          result: {
            status: 'completed',
            executionId: 'execution-log-1',
            timedOut: false,
            steps: [{
              nodeType: 'end',
              status: 'completed',
              output: { images: ['/static/uploads/generated.png'] },
            }],
          },
        };
      },
    },
  };

  try {
    const result = await generateImages('edit-image', {
      images: ['/static/uploads/composite.png'],
      prompt: 'reskin',
    });
    assert.deepEqual(receivedArgs.input.images, [
      'http://localhost:3000/static/uploads/composite.png',
    ]);
    assert.deepEqual(result.urls, ['http://localhost:3000/static/uploads/generated.png']);
    assert.equal(result.resources.length, 1);
    assert.equal(result.resources[0].url, 'http://localhost:3000/static/uploads/generated.png');
    assert.equal(result.resources[0].thumb, '/api/thumb.jpg');
    assert.deepEqual(result.workflowExecution, { workflowId: 'edit-image', logId: 'execution-log-1' });
    assert.equal(thumbnailArgs.url, 'http://localhost:3000/static/uploads/generated.png');
    assert.match(thumbnailArgs.target, /^thumbs\/generated\/.+\.jpg$/);
  } finally {
    globalThis.window = previousWindow;
  }
});

test('generateImages forwards the frozen execution target in request metadata', async () => {
  const { generateImages } = loadWorkflowModule();
  const previousWindow = globalThis.window;
  let receivedOptions;
  globalThis.window = {
    location: { origin: 'http://localhost:3000' },
    AgentSpaces: {
      downloadImage: async (url) => ({ httpUrl: url }),
      generateThumbnail: async ({ url }) => ({ httpUrl: url }),
      callPluginTool: async (_plugin, _tool, _args, options) => {
        receivedOptions = options;
        return {
          success: true,
          result: {
            status: 'completed',
            steps: [{ nodeType: 'end', status: 'completed', output: { images: ['result.png'] } }],
          },
        };
      },
    },
  };
  const executionTarget = {
    groupId: 'group-1',
    mode: 'assets',
    runId: 'asset-1',
    templateNodeId: 'node-1',
    nodeId: 'group-run-node:group-1:asset-1:node-1',
  };
  try {
    await generateImages('image-workflow', {}, { executionTarget });
    assert.deepEqual(receivedOptions.meta.executionTarget, executionTarget);
  } finally {
    globalThis.window = previousWindow;
  }
});

test('generateImages deferPersistence leaves external images for the background queue', async () => {
  const { generateImages } = loadWorkflowModule();
  const previousWindow = globalThis.window;
  let browserDownloads = 0;
  globalThis.window = {
    location: { origin: 'http://localhost:3000' },
    AgentSpaces: {
      downloadImage: async () => { browserDownloads += 1; throw new Error('must not download in browser'); },
      generateThumbnail: async ({ url }) => ({ httpUrl: url }),
      callPluginTool: async () => ({
        success: true,
        result: {
          status: 'completed',
          steps: [{
            nodeType: 'end',
            status: 'completed',
            output: { images: ['https://cdn.example.com/result.png'] },
          }],
        },
      }),
    },
  };
  try {
    const result = await generateImages('image-workflow', {}, { deferPersistence: true });
    assert.deepEqual(result.urls, ['https://cdn.example.com/result.png']);
    assert.equal(browserDownloads, 0);
  } finally {
    globalThis.window = previousWindow;
  }
});
