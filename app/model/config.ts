import SSHConfig, {Directive, LineType} from "ssh-config";
import * as fs from "fs";
import {Section} from "ssh-config/src/ssh-config";

export class Config {
    public hosts: string[] = [];
    public keys: string[] = [];
    public content: string = '';

    public path: string = '';
    public cfg: SSHConfig = [] as unknown as SSHConfig;
}

export default class SSH {

    private strict: boolean = true;

    constructor(strict: boolean = true) {
        this.strict = strict;
    }

    public parse(path: string): Config {
        const config = new Config();
        const content = fs.readFileSync(path, 'utf8');
        config.content = content;
        config.path = path;
        config.cfg = SSHConfig.parse(content);
        config.hosts = config.cfg
            .filter(_ => _.type === LineType.DIRECTIVE)
            .map(_ => (_ as Section))
            .filter(_ => !this.strict || _.config.filter(__ => __.type === LineType.COMMENT).map(__ => __.content === '# -- added by sshed').length > 0 )
            .map(_ => _.value as string);
        config.keys = config.cfg.filter((l) => l.type === LineType.DIRECTIVE).map((l) => (l as Directive).value as string);

        return config;
    }

}
