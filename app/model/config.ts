import SSHConfig, { Directive, LineType, Section } from 'ssh-config';
import * as fs from 'fs';
import { homedir } from 'os';
import { dirname, isAbsolute, join, resolve } from 'path';
import Host from '@app/model/host';

const MASK_PATTERN_REGEXP = /[*!?]/;

function convertTilde(p: string): string {
    if (p === '~') {
        return homedir();
    }
    if (p.startsWith('~/')) {
        return join(homedir(), p.slice(2));
    }
    return p;
}

function globToRegExp(pattern: string): RegExp {
    const escaped = pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&');
    const regexStr = escaped.replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]');
    return new RegExp(`^${regexStr}$`);
}

function expandIncludePattern(rawPattern: string, baseDir: string): string[] {
    const expanded = convertTilde(rawPattern);
    const fullPattern = isAbsolute(expanded) ? expanded : resolve(baseDir, expanded);

    if (!/[*?]/.test(fullPattern)) {
        return fs.existsSync(fullPattern) && fs.statSync(fullPattern).isFile() ? [fullPattern] : [];
    }

    const dir = dirname(fullPattern);
    const filePattern = fullPattern.slice(dir.length + (dir.endsWith('/') ? 0 : 1));
    if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) {
        return [];
    }

    const matcher = globToRegExp(filePattern);
    return fs
        .readdirSync(dir)
        .sort()
        .map((entry) => join(dir, entry))
        .filter((fullPath) => {
            const name = fullPath.slice(dir.length + (dir.endsWith('/') ? 0 : 1));
            return matcher.test(name) && fs.statSync(fullPath).isFile();
        });
}

function collectFilesInDir(dirPath: string): string[] {
    if (!fs.existsSync(dirPath) || !fs.statSync(dirPath).isDirectory()) {
        return [];
    }
    return fs
        .readdirSync(dirPath)
        .sort()
        .filter((name) => !name.startsWith('.'))
        .map((name) => join(dirPath, name))
        .filter((fullPath) => fs.statSync(fullPath).isFile());
}

function getSectionPatterns(section: Section): string[] {
    const raw = Array.isArray(section.value)
        ? section.value.map((v) => v.val)
        : typeof section.value === 'string'
          ? section.value.split(/\s+/).filter(Boolean)
          : [];

    const patterns: string[] = [];
    for (const token of raw) {
        const hashIdx = token.indexOf('#');
        if (hashIdx !== -1) {
            const beforeHash = token.slice(0, hashIdx);
            if (beforeHash) {
                patterns.push(beforeHash);
            }
            break;
        }
        patterns.push(token);
    }
    return patterns;
}

export interface ParsedFile {
    path: string;
    content: string;
    cfg: SSHConfig;
    includedByMain: boolean;
}

export class Config {
    public hosts: string[] = [];
    public keys: string[] = [];
    public content: string = '';

    public path: string = '';
    public cfg: SSHConfig = SSHConfig.parse('');
    public files: ParsedFile[] = [];
    public extraDirs: string[] = [];

    private getFileEntry(filePath: string): ParsedFile | undefined {
        const resolved = resolve(filePath);
        return this.files.find((f) => resolve(f.path) === resolved);
    }

    public get(k: string): Host | null {
        for (const file of this.files) {
            for (const node of file.cfg) {
                if (node.type !== LineType.DIRECTIVE || node.param.toLowerCase() !== 'host') {
                    continue;
                }
                const section = node as Section;
                const patterns = getSectionPatterns(section);
                if (patterns.includes(k)) {
                    const h = Host.createFromConfig(section);
                    h.key = k;
                    h.sourceFile = file.path;
                    return h;
                }
            }
        }
        return null;
    }

    public getAll(): Map<string, Host> {
        const hs = new Map<string, Host>();
        for (const file of this.files) {
            for (const node of file.cfg) {
                if (node.type !== LineType.DIRECTIVE || node.param.toLowerCase() !== 'host') {
                    continue;
                }
                const section = node as Section;
                const patterns = getSectionPatterns(section);
                for (const pattern of patterns) {
                    if (!MASK_PATTERN_REGEXP.test(pattern) && !hs.has(pattern)) {
                        const hh = Host.createFromConfig(section);
                        hh.key = pattern;
                        hh.sourceFile = file.path;
                        hs.set(hh.key, hh);
                    }
                }
            }
        }
        return hs;
    }

    public isIncludedByMain(filePath: string): boolean {
        const entry = this.getFileEntry(filePath);
        return entry ? entry.includedByMain : false;
    }

    public add(h: Host, targetFile?: string): void {
        const existing = this.get(h.key);
        const destPath = targetFile ?? (existing?.sourceFile || this.path);

        this.remove(h.key);

        let entry = this.getFileEntry(destPath);
        if (!entry) {
            const content = fs.existsSync(destPath) ? fs.readFileSync(destPath, 'utf8') : '';
            entry = {
                path: destPath,
                content,
                cfg: SSHConfig.parse(content),
                includedByMain: resolve(destPath) === resolve(this.path),
            };
            this.files.push(entry);
        }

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

        entry.cfg.append(configObj);
        const added = entry.cfg.find({ Host: h.key }) as Section | undefined;
        if (added) {
            added.after = '\n';
            for (const val of h.localForward) {
                added.config.push({
                    type: LineType.DIRECTIVE,
                    before: '  ',
                    after: '\n',
                    separator: ' ',
                    param: 'LocalForward',
                    value: val,
                } as unknown as Directive);
            }
            for (const val of h.remoteForward) {
                added.config.push({
                    type: LineType.DIRECTIVE,
                    before: '  ',
                    after: '\n',
                    separator: ' ',
                    param: 'RemoteForward',
                    value: val,
                } as unknown as Directive);
            }
            for (const val of h.dynamicForward) {
                added.config.push({
                    type: LineType.DIRECTIVE,
                    before: '  ',
                    after: '\n',
                    separator: ' ',
                    param: 'DynamicForward',
                    value: val,
                } as unknown as Directive);
            }
            added.config.unshift({
                type: LineType.COMMENT,
                before: '  ',
                after: '\n',
                content: '# -- added by sshed',
            } as unknown as Directive);
        }
        h.sourceFile = entry.path;

        if (resolve(entry.path) === resolve(this.path)) {
            this.cfg = entry.cfg;
        }
    }

    public remove(p: string): void {
        for (const file of this.files) {
            const toRemove = file.cfg.filter((node) => {
                if (node.type !== LineType.DIRECTIVE || node.param.toLowerCase() !== 'host') {
                    return false;
                }
                const patterns = getSectionPatterns(node as Section);
                return patterns.some((pattern) => !MASK_PATTERN_REGEXP.test(pattern) && pattern === p);
            });

            for (const node of toRemove) {
                const idx = file.cfg.indexOf(node);
                if (idx !== -1) {
                    file.cfg.splice(idx, 1);
                }
            }
        }
    }

    public save(): void {
        for (const file of this.files) {
            const nextContent = file.cfg.toString();
            if (nextContent !== file.content || !fs.existsSync(file.path)) {
                this.saveContent(nextContent, file.path);
                file.content = nextContent;
            }
        }
    }

    public saveContent(data: string, targetPath: string = this.path): void {
        const dir = dirname(targetPath);
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
        fs.writeFileSync(targetPath, data, { mode: 0o644 });
    }

    public toString(): string {
        return this.cfg.toString();
    }
}

export default class SSH {
    public parse(path: string): Config {
        const config = new Config();
        config.path = path;
        const baseDir = dirname(resolve(path));

        const mainContent = fs.existsSync(path) ? fs.readFileSync(path, 'utf8') : '';
        config.content = mainContent;
        config.cfg = SSHConfig.parse(mainContent);

        const seenFiles = new Set<string>([resolve(path)]);
        config.files.push({
            path,
            content: mainContent,
            cfg: config.cfg,
            includedByMain: true,
        });

        // 1. Discover files from Include directives in the main config
        for (const node of config.cfg) {
            if (node.type === LineType.DIRECTIVE && node.param.toLowerCase() === 'include') {
                const val = typeof node.value === 'string' ? node.value : String(node.value ?? '');
                for (const pattern of val.split(/\s+/).filter(Boolean)) {
                    for (const incPath of expandIncludePattern(pattern, baseDir)) {
                        const resolvedInc = resolve(incPath);
                        if (!seenFiles.has(resolvedInc)) {
                            seenFiles.add(resolvedInc);
                            const incContent = fs.readFileSync(incPath, 'utf8');
                            config.files.push({
                                path: incPath,
                                content: incContent,
                                cfg: SSHConfig.parse(incContent),
                                includedByMain: true,
                            });
                        }
                    }
                }
            }
        }

        // 2. Also scan config.d and ssh.d directories next to the main config
        for (const dirName of ['config.d', 'ssh.d']) {
            const dDir = join(baseDir, dirName);
            if (fs.existsSync(dDir) && fs.statSync(dDir).isDirectory()) {
                config.extraDirs.push(dDir);
                for (const filePath of collectFilesInDir(dDir)) {
                    const resolvedFile = resolve(filePath);
                    if (!seenFiles.has(resolvedFile)) {
                        seenFiles.add(resolvedFile);
                        const fileContent = fs.readFileSync(filePath, 'utf8');
                        config.files.push({
                            path: filePath,
                            content: fileContent,
                            cfg: SSHConfig.parse(fileContent),
                            includedByMain: false,
                        });
                    }
                }
            }
        }

        // 3. Collect hosts and IdentityFile keys across all discovered files
        for (const file of config.files) {
            for (const node of file.cfg) {
                if (node.type !== LineType.DIRECTIVE || node.param.toLowerCase() !== 'host') {
                    continue;
                }
                const section = node as Section;
                for (const pattern of getSectionPatterns(section)) {
                    if (!MASK_PATTERN_REGEXP.test(pattern) && !config.hosts.includes(pattern)) {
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
        }

        return config;
    }
}
