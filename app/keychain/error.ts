export class ErrNotFound extends Error {
    public readonly key: string;

    constructor(key: string) {
        super(`Record for host ${key} not found`);
        this.name = 'ErrNotFound';
        this.key = key;
    }
}
