import {
    createPrompt,
    useState,
    useKeypress,
    usePrefix,
    usePagination,
    useEffect,
    useMemo,
    isDownKey,
    isEnterKey,
    isTabKey,
    isUpKey,
    makeTheme,
} from '@inquirer/core';
import ansiColors from 'ansi-colors';

export class PromptCancelledError extends Error {
    constructor() {
        super('Prompt cancelled');
        this.name = 'PromptCancelledError';
    }
}

export interface SearchChoice {
    name: string;
    value: string;
}

const INFO_BOX_HEIGHT = 6;

function formatFixedInfoBox(lines: string[]): string {
    const body = lines.length > 0 ? [...lines] : [ansiColors.dim('No details available')];
    if (body.length > INFO_BOX_HEIGHT) {
        body.splice(INFO_BOX_HEIGHT - 1, body.length - (INFO_BOX_HEIGHT - 1), ansiColors.dim('… (Tab for full info)'));
    }
    while (body.length < INFO_BOX_HEIGHT) {
        body.push('');
    }
    return [ansiColors.dim('────────────────────────────────────────'), ...body].join('\n');
}

export interface SearchConfig {
    message: string;
    pageSize?: number;
    source: (term: string | undefined) => SearchChoice[] | Promise<SearchChoice[]>;
    getInfo?: (value: string) => string[];
}

const searchTheme = {
    icon: { cursor: '❯' },
    style: {
        searchTerm: (text: string) => ansiColors.cyan(text),
        keysHelpTip: (keys: [string, string][]) =>
            keys.map(([key, action]) => `${ansiColors.bold(key)} ${ansiColors.dim(action)}`).join(ansiColors.dim(' • ')),
    },
};

export const searchableSelect = createPrompt<string, SearchConfig>((config, done) => {
    const { pageSize = 16 } = config;
    const theme = makeTheme(searchTheme);
    const [status, setStatus] = useState<'loading' | 'idle' | 'done'>('loading');
    const [searchTerm, setSearchTerm] = useState('');
    const [searchResults, setSearchResults] = useState<SearchChoice[]>([]);
    const [infoMode, setInfoMode] = useState<'none' | 'inline' | 'full'>('none');
    const prefix = usePrefix({ status, theme });

    const bounds = useMemo(() => {
        const first = searchResults.length > 0 ? 0 : -1;
        const last = searchResults.length - 1;
        return { first, last };
    }, [searchResults]);

    const [active = bounds.first, setActive] = useState<number | undefined>(undefined);

    useEffect(() => {
        let cancelled = false;
        setStatus('loading');
        Promise.resolve(config.source(searchTerm || undefined)).then((results) => {
            if (!cancelled) {
                setActive(undefined);
                setSearchResults(results);
                setStatus('idle');
            }
        });
        return () => {
            cancelled = true;
        };
    }, [searchTerm]);

    const selectedChoice = active >= 0 ? searchResults[active] : undefined;

    useKeypress((key, rl) => {
        if (key.name === 'escape') {
            if (infoMode !== 'none') {
                setInfoMode('none');
                return;
            }
            setStatus('done');
            if (process.stdin.isTTY && typeof process.stdin.setRawMode === 'function') {
                process.stdin.setRawMode(false);
            }
            rl.close();
            process.stdout.write('\x1B[?25h\n');
            process.exit(0);
        } else if (isEnterKey(key)) {
            if (selectedChoice) {
                setStatus('done');
                done(selectedChoice.value);
            } else {
                rl.write(searchTerm);
            }
        } else if (isTabKey(key) && selectedChoice) {
            rl.clearLine(0);
            rl.write(searchTerm);
            if (config.getInfo) {
                setInfoMode(infoMode === 'full' ? 'none' : 'full');
            }
        } else if (status !== 'loading' && key.name === 'right' && config.getInfo) {
            setInfoMode(infoMode === 'inline' ? 'none' : 'inline');
        } else if (status !== 'loading' && key.name === 'left' && infoMode !== 'none') {
            setInfoMode('none');
        } else if (status !== 'loading' && (isUpKey(key) || isDownKey(key))) {
            if (searchResults.length > 0) {
                const offset = isUpKey(key) ? -1 : 1;
                const next = Math.max(bounds.first, Math.min(bounds.last, active + offset));
                setActive(next);
            }
        } else if (status !== 'loading' && (key.name === 'pageup' || key.name === 'pagedown')) {
            if (searchResults.length > 0) {
                const offset = key.name === 'pageup' ? -pageSize : pageSize;
                const next = Math.max(bounds.first, Math.min(bounds.last, active + offset));
                setActive(next);
            }
        } else {
            setSearchTerm(rl.line);
        }
    });

    const message = theme.style.message(config.message, status);

    if (status === 'done' && selectedChoice) {
        return [prefix, message, theme.style.answer(selectedChoice.name)].filter(Boolean).join(' ');
    }

    if (infoMode === 'full' && selectedChoice && config.getInfo) {
        const infoLines = config.getInfo(selectedChoice.value);
        const infoBody =
            infoLines.length > 0 ? infoLines.join('\n') : ansiColors.dim('No details available');
        const infoHelp = theme.style.keysHelpTip([
            ['← / Esc / Tab', 'back'],
            ['⏎', 'select'],
        ]);
        return [
            [prefix, message, ansiColors.cyan(selectedChoice.name)].filter(Boolean).join(' '),
            infoBody,
            '',
            infoHelp,
        ].join('\n');
    }

    const page = usePagination({
        items: searchResults,
        active,
        renderItem({ item, isActive }) {
            const color = isActive ? theme.style.highlight : (x: string) => x;
            const cursor = isActive ? theme.icon.cursor : ' ';
            return color(`${cursor} ${item.name}`);
        },
        pageSize,
        loop: false,
    });

    const searchStr = searchTerm ? theme.style.searchTerm(searchTerm) : '';
    const helpItems: [string, string][] = [
        ['↑↓ / PgUp PgDn', 'navigate'],
        ...(config.getInfo && infoMode === 'none' ? ([['→', 'info']] as [string, string][]) : []),
        ...(config.getInfo ? ([['Tab', 'full info']] as [string, string][]) : []),
        ['⏎', 'select'],
        infoMode !== 'none' ? ['← / Esc', 'back'] : ['Esc', 'exit'],
    ];
    const helpLine = theme.style.keysHelpTip(helpItems);
    const error =
        searchResults.length === 0 && searchTerm !== '' && status === 'idle'
            ? theme.style.error('No results found')
            : '';

    const pageLines = page ? page.split('\n') : [];
    while (pageLines.length < pageSize) {
        pageLines.push('');
    }
    const body = error ? error : pageLines.join('\n');

    const infoBlock =
        infoMode === 'inline' && selectedChoice && config.getInfo
            ? formatFixedInfoBox(config.getInfo(selectedChoice.value))
            : '';

    return [
        [prefix, message, searchStr].filter(Boolean).join(' '),
        body,
        ...(infoBlock ? [infoBlock] : []),
        '',
        helpLine,
    ].join('\n');
});

export interface CheckboxConfig {
    message: string;
    pageSize?: number;
    required?: boolean;
    choices: SearchChoice[];
    getInfo?: (value: string) => string[];
}

export const searchableCheckbox = createPrompt<string[], CheckboxConfig>((config, done) => {
    const { pageSize = 16, required = false, choices } = config;
    const theme = makeTheme(searchTheme);
    const [status, setStatus] = useState<'idle' | 'done'>('idle');
    const [searchTerm, setSearchTerm] = useState('');
    const [selected, setSelected] = useState<string[]>([]);
    const [errorMsg, setErrorMsg] = useState('');
    const [infoMode, setInfoMode] = useState<'none' | 'inline' | 'full'>('none');
    const prefix = usePrefix({ status, theme });

    const filtered = useMemo(() => {
        const q = searchTerm.toLowerCase();
        return choices.filter((c) => c.name.toLowerCase().includes(q));
    }, [choices, searchTerm]);

    const bounds = useMemo(() => {
        const first = filtered.length > 0 ? 0 : -1;
        const last = filtered.length - 1;
        return { first, last };
    }, [filtered]);

    const [active = bounds.first, setActive] = useState<number | undefined>(undefined);
    const currentItem = active >= 0 ? filtered[active] : undefined;

    useKeypress((key, rl) => {
        setErrorMsg('');
        if (key.name === 'escape') {
            if (infoMode !== 'none') {
                setInfoMode('none');
                return;
            }
            setStatus('done');
            if (process.stdin.isTTY && typeof process.stdin.setRawMode === 'function') {
                process.stdin.setRawMode(false);
            }
            rl.close();
            process.stdout.write('\x1B[?25h\n');
            process.exit(0);
        } else if (isEnterKey(key)) {
            if (required && selected.length === 0) {
                setErrorMsg('At least one server must be selected');
                return;
            }
            setStatus('done');
            done(selected);
        } else if (isTabKey(key) && currentItem) {
            rl.clearLine(0);
            rl.write(searchTerm);
            if (config.getInfo) {
                setInfoMode(infoMode === 'full' ? 'none' : 'full');
            }
        } else if (key.name === 'space' && currentItem) {
            rl.clearLine(0);
            rl.write(searchTerm);
            const val = currentItem.value;
            setSelected(
                selected.includes(val) ? selected.filter((v) => v !== val) : [...selected, val]
            );
        } else if (key.name === 'right' && config.getInfo) {
            setInfoMode(infoMode === 'inline' ? 'none' : 'inline');
        } else if (key.name === 'left' && infoMode !== 'none') {
            setInfoMode('none');
        } else if (isUpKey(key) || isDownKey(key)) {
            if (filtered.length > 0) {
                const offset = isUpKey(key) ? -1 : 1;
                const next = Math.max(bounds.first, Math.min(bounds.last, active + offset));
                setActive(next);
            }
        } else if (key.name === 'pageup' || key.name === 'pagedown') {
            if (filtered.length > 0) {
                const offset = key.name === 'pageup' ? -pageSize : pageSize;
                const next = Math.max(bounds.first, Math.min(bounds.last, active + offset));
                setActive(next);
            }
        } else {
            setActive(undefined);
            setSearchTerm(rl.line);
        }
    });

    const message = theme.style.message(config.message, status);

    if (status === 'done') {
        return [prefix, message, theme.style.answer(selected.join(', '))].filter(Boolean).join(' ');
    }

    if (infoMode === 'full' && currentItem && config.getInfo) {
        const infoLines = config.getInfo(currentItem.value);
        const infoBody =
            infoLines.length > 0 ? infoLines.join('\n') : ansiColors.dim('No details available');
        const infoHelp = theme.style.keysHelpTip([['← / Esc / Tab', 'back']]);
        return [
            [prefix, message, ansiColors.cyan(currentItem.name)].filter(Boolean).join(' '),
            infoBody,
            '',
            infoHelp,
        ].join('\n');
    }

    const page = usePagination({
        items: filtered,
        active,
        renderItem({ item, isActive }) {
            const isChecked = selected.includes(item.value);
            const checkboxIcon = isChecked ? ansiColors.green('◉') : '◯';
            const cursor = isActive ? theme.icon.cursor : ' ';
            const line = `${cursor} ${checkboxIcon} ${item.name}`;
            return isActive ? theme.style.highlight(line) : line;
        },
        pageSize,
        loop: false,
    });

    const pageLines = page ? page.split('\n') : [];
    while (pageLines.length < pageSize) {
        pageLines.push('');
    }
    const body =
        errorMsg
            ? theme.style.error(errorMsg)
            : filtered.length === 0 && searchTerm !== ''
              ? theme.style.error('No results found')
              : pageLines.join('\n');

    const searchStr = searchTerm ? theme.style.searchTerm(searchTerm) : '';
    const helpItems: [string, string][] = [
        ['↑↓ / PgUp PgDn', 'navigate'],
        ['Space', 'toggle'],
        ...(config.getInfo && infoMode === 'none' ? ([['→', 'info']] as [string, string][]) : []),
        ...(config.getInfo ? ([['Tab', 'full info']] as [string, string][]) : []),
        ['⏎', 'confirm'],
        infoMode !== 'none' ? ['← / Esc', 'back'] : ['Esc', 'exit'],
    ];
    const helpLine = theme.style.keysHelpTip(helpItems);

    const infoBlock =
        infoMode === 'inline' && currentItem && config.getInfo
            ? formatFixedInfoBox(config.getInfo(currentItem.value))
            : '';

    return [
        [prefix, message, searchStr].filter(Boolean).join(' '),
        body,
        ...(infoBlock ? [infoBlock] : []),
        '',
        helpLine,
    ].join('\n');
});
