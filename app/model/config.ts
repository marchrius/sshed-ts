import SSHConfig, { Directive, LineType, Section } from 'ssh-config';
import * as fs from 'fs';
import { homedir } from 'os';
import { dirname, join } from 'path';
import Host from '@app/model/host';

const MASK_PATTERN_REGEXP = /[*!?]/;

function convertTilde(p: string): string {
    if (p.length > 2 && p.startsWith('~/')) {
        return join(homedir(), p.slice(2));
    }
    return p;
}

function getSectionPatterns(section: Section): string[] {
    if (Array.isArray(section.value)) {
        return section.value.map((v) => v.val);
    }
    if (typeof section.value === 'string') {
        return section.value.split(/\s+/).filter(Boolean);
    }
    return [];
}

export class Config {
    public hosts: string[] = [];
    public keys: string[] = [];
    public content: string = '';

    public path: string = '';
    public cfg: SSHConfig = SSHConfig.parse('');

    public get(k: string): Host | null {
        for (const node of this.cfg) {
            if (node.type !== LineType.DIRECTIVE || node.param.toLowerCase() !== 'host') {
                continue;
            }
            const section = node as Section;
            const patterns = getSectionPatterns(section);
            if (patterns.includes(k)) {
                const h = Host.createFromConfig(section);
                h.key = k;
                return h;
            }
        }
        return null;
    }

    public getAll(): Map<string, Host> {
        const hs = new Map<string, Host>();
        for (const node of this.cfg) {
            if (node.type !== LineType.DIRECTIVE || node.param.toLowerCase() !== 'host') {
                continue;
            }
            const section = node as Section;
            const patterns = getSectionPatterns(section);
            for (const pattern of patterns) {
                if (!MASK_PATTERN_REGEXP.test(pattern)) {
                    const hh = Host.createFromConfig(section);
                    hh.key = pattern;
                    hs.set(hh.key, hh);
                }
            }
        }
        return hs;
    }

    public add(h: Host): void {
        this.remove(h.key);

        const configObj: Record<string, string | string[]> = {
            Host: h.key,
        };
        if (h.hostname !== '') {
            configObj['HostName'] = h.hostname;
        }
        if (h.port !== '') {
            configObj['Port'] = h.port;
        }
        if (h.user !== '') {
            configObj['User'] = h.user;
        }
        if (h.identityFile !== '') {
            configObj['IdentityFile'] = h.identityFile;
        }
        for (const [key, option] of Object.entries(h.options)) {
            if (option === '') continue;
            configObj[key] = option;
        }

        this.cfg.append(configObj);
        const added = this.cfg.find({ Host: h.key }) as Section | undefined;
        if (added) {
            added.after = ' # -- added by sshed\n';
        }
    }

    public remove(p: string): void {
        const toRemove = this.cfg.filter((node) => {
            if (node.type !== LineType.DIRECTIVE || node.param.toLowerCase() !== 'host') {
                return false;
            }
            const patterns = getSectionPatterns(node as Section);
            return patterns.some((pattern) => !MASK_PATTERN_REGEXP.test(pattern) && pattern === p);
        });

        for (const node of toRemove) {
            const idx = this.cfg.indexOf(node);
            if (idx !== -1) {
                this.cfg.splice(idx, 1);
            }
        }
    }

    public save(): void {
        this.saveContent(this.toString());
    }

    public saveContent(data: string): void {
        const dir = dirname(this.path);
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
        fs.writeFileSync(this.path, data, { mode: 0o644 });
    }

    public toString(): string {
        return this.cfg.toString();
    }
}

export default class SSH {
    public parse(path: string): Config {
        const config = new Config();
        config.path = path;
        if (fs.existsSync(path)) {
            config.content = fs.readFileSync(path, 'utf8');
        }
        config.cfg = SSHConfig.parse(config.content);

        for (const node of config.cfg) {
            if (node.type !== LineType.DIRECTIVE || node.param.toLowerCase() !== 'host') {
                continue;
            }
            const section = node as Section;
            for (const pattern of getSectionPatterns(section)) {
                if (!MASK_PATTERN_REGEXP.test(pattern)) {
                    config.hosts.push(pattern);
                }
            }
            for (const sub of section.config ?? []) {
                if (sub.type !== LineType.DIRECTIVE) continue;
                const d = sub as Directive;
                if (d.param !== 'IdentityFile') continue;
                const keyPath = convertTilde(typeof d.value === 'string' ? d.value : String(d.value ?? ''));
                if (keyPath && !config.keys.includes(keyPath)) {
                    config.keys.push(keyPath);
                }
            }
        }

        return config;
    }
}
