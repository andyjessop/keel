import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const endpoint = '/api/service-desk';

export function pilotApi() {
    async function attach(server) {
        const { createPilotData, InvalidRequest } = await import('./pilot-data.mjs');
        const directory = mkdtempSync(join(tmpdir(), 'keel-service-desk-'));
        const data = createPilotData(join(directory, 'cases.sqlite'));
        server.httpServer?.once('close', () => {
            data.close();
            rmSync(directory, { recursive: true, force: true });
        });
        server.middlewares.use(endpoint, async (request, response) => {
            function reply(status, body) {
                response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
                response.end(JSON.stringify(body));
            }
            try {
                const url = new URL(request.url, 'http://localhost');
                if (url.pathname === '/teams' && request.method === 'GET') {
                    reply(200, data.lookup((url.searchParams.get('q') ?? '').trim().slice(0, 100).toLowerCase()));
                } else if (url.pathname === '/cases' && request.method === 'GET') {
                    reply(200, data.cases(url.searchParams));
                } else if (url.pathname === '/resolve' && request.method === 'POST') {
                    if (request.headers['content-type'] !== 'application/json') {
                        reply(415, { message: 'Send a JSON request.' });
                        return;
                    }
                    let body = '';
                    for await (const chunk of request) {
                        body += chunk;
                        if (body.length > 4_096) {
                            reply(413, { message: 'Request is too large.' });
                            return;
                        }
                    }
                    reply(200, data.resolve(JSON.parse(body)?.ids));
                } else {
                    reply(404, { message: 'Report endpoint not found.' });
                }
            } catch (error) {
                if (error instanceof InvalidRequest || error instanceof SyntaxError) {
                    reply(400, { message: error.message });
                } else {
                    console.error(error);
                    reply(500, { message: 'The service desk could not complete the request.' });
                }
            }
        });
    }
    return { name: 'service-desk-pilot', configureServer: attach, configurePreviewServer: attach };
}
