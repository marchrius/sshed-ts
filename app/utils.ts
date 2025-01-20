import printf from "printf";
import {vsprintf} from 'sprintf-js';

export function sprintf(format: string, ...args: any[]): string {
    return vsprintf(format, args);
}

export {printf};
