import ansiColors from 'ansi-colors';

export interface HostPanelState {
    key: string;
    lines: string[];
    status: 'running' | 'done' | 'error';
    exitCode?: number;
}

export class LiveDashboard {
    private panels: Map<string, HostPanelState> = new Map();
    private order: string[] = [];
    private renderScheduled = false;

    constructor(keys: string[]) {
        for (const k of keys) {
            this.order.push(k);
            this.panels.set(k, { key: k, lines: [], status: 'running' });
        }
    }

    public start(): void {
        process.stdout.write('\x1b[?25l\x1b[2J\x1b[H');
        this.render();
    }

    public appendLine(key: string, line: string, isStderr: boolean): void {
        const panel = this.panels.get(key);
        if (!panel) return;
        const text = isStderr ? ansiColors.red(line) : line;
        panel.lines.push(text);
        if (panel.lines.length > 200) {
            panel.lines.shift();
        }
        this.scheduleRender();
    }

    public finish(key: string, code: number): void {
        const panel = this.panels.get(key);
        if (!panel) return;
        panel.status = code === 0 ? 'done' : 'error';
        panel.exitCode = code;
        this.scheduleRender();
    }

    public stop(): void {
        this.render();
        process.stdout.write('\x1b[?25h\n');
    }

    private scheduleRender(): void {
        if (this.renderScheduled) return;
        this.renderScheduled = true;
        setTimeout(() => {
            this.renderScheduled = false;
            this.render();
        }, 40);
    }

    private render(): void {
        const rows = Math.max(12, process.stdout.rows ?? 24);
        const cols = Math.max(40, process.stdout.columns ?? 80);
        const count = Math.max(1, this.order.length);
        const linesPerPanel = Math.max(3, Math.floor((rows - 1) / count));
        const bodyLinesCount = Math.max(1, linesPerPanel - 1);

        const out: string[] = ['\x1b[H'];
        for (const key of this.order) {
            const panel = this.panels.get(key)!;
            const statusBadge =
                panel.status === 'running'
                    ? ansiColors.yellow('running')
                    : panel.status === 'done'
                      ? ansiColors.green('done')
                      : ansiColors.red(`exit ${panel.exitCode ?? 1}`);
            const headerText = `── ${ansiColors.cyan(panel.key)} [${statusBadge}] `;
            const padLen = Math.max(0, cols - stripAnsi(headerText).length);
            out.push(`${headerText}${'─'.repeat(padLen)}\x1b[K`);

            const visible = panel.lines.slice(-bodyLinesCount);
            for (let i = 0; i < bodyLinesCount; i++) {
                const line = visible[i] ?? '';
                out.push(`${truncateAnsi(line, cols)}\x1b[K`);
            }
        }
        out.push('\x1b[J');
        process.stdout.write(out.join('\n'));
    }
}

function stripAnsi(str: string): string {
    return str.replace(/\x1b\[[0-9;]*m/g, '');
}

function truncateAnsi(str: string, maxCols: number): string {
    const plain = stripAnsi(str);
    if (plain.length <= maxCols) return str;
    return plain.slice(0, Math.max(0, maxCols - 1)) + '…';
}
