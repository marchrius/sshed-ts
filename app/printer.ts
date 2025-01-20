import {printf as _printf} from "@app/utils";
import ansiColors from "ansi-colors";

export class Printer {

    private readonly stream: NodeJS.WritableStream;

    public constructor(stream: NodeJS.WritableStream) {
        this.stream = stream;
    }

    public printf(f: string, ...args: any[]): void {
        _printf(this.stream, f, ...args);
    }

    public error(f: string, ...args: any[]): void {
        this.printf(`%s ${f}`, ...[ansiColors.red('[E]'), ...args]);
    }

    public warn(f: string, ...args: any[]): void {
        this.printf(`%s ${f}`, ...[ansiColors.redBright('[W]'), ...args]);
    }

    public info(f: string, ...args: any[]): void {
        this.printf(`%s ${f}`, ...[ansiColors.blueBright('[I]'), ...args]);
    }

    public success(f: string, ...args: any[]): void {
        this.printf(`%s ${f}`, ...[ansiColors.greenBright('[S]'), ...args]);
    }
}

export class ConsolePrinter extends Printer {
    public constructor() {
        super(process.stdout);
    }
}
