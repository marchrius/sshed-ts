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

export interface SearchConfig {
    message: string;
    pageSize?: number;
    source: (term: string | undefined) => SearchChoice[] | Promise<SearchChoice[]>;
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
            rl.write(selectedChoice.name);
            setSearchTerm(selectedChoice.name);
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
    const helpLine = theme.style.keysHelpTip([
        ['↑↓ / PgUp PgDn', 'navigate'],
        ['⏎', 'select'],
        ['Esc', 'exit'],
    ]);
    const error =
        searchResults.length === 0 && searchTerm !== '' && status === 'idle'
            ? theme.style.error('No results found')
            : '';

    const pageLines = page ? page.split('\n') : [];
    while (pageLines.length < pageSize) {
        pageLines.push('');
    }
    const body = error ? error : pageLines.join('\n');

    return [[prefix, message, searchStr].filter(Boolean).join(' '), body, '', helpLine].join('\n');
});

export interface CheckboxConfig {
    message: string;
    pageSize?: number;
    required?: boolean;
    choices: SearchChoice[];
}

export const searchableCheckbox = createPrompt<string[], CheckboxConfig>((config, done) => {
    const { pageSize = 16, required = false, choices } = config;
    const theme = makeTheme(searchTheme);
    const [status, setStatus] = useState<'idle' | 'done'>('idle');
    const [searchTerm, setSearchTerm] = useState('');
    const [selected, setSelected] = useState<string[]>([]);
    const [errorMsg, setErrorMsg] = useState('');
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
        } else if (key.name === 'space' && currentItem) {
            rl.clearLine(0);
            rl.write(searchTerm);
            const val = currentItem.value;
            setSelected(
                selected.includes(val) ? selected.filter((v) => v !== val) : [...selected, val]
            );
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
    const helpLine = theme.style.keysHelpTip([
        ['↑↓ / PgUp PgDn', 'navigate'],
        ['Space', 'toggle'],
        ['⏎', 'confirm'],
        ['Esc', 'exit'],
    ]);

    return [[prefix, message, searchStr].filter(Boolean).join(' '), body, '', helpLine].join('\n');
});
