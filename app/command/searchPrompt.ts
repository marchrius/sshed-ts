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
        if (isEnterKey(key)) {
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
