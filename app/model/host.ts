import SSHConfig, {Directive, Line, LineType, parse, Section} from 'ssh-config';

export default class Host {
    public key: string;
    public hostname: string;
    public port: string;
    public user: string;
    public identityFile: string;
    public options: Record<string, string>;
    public credentials: Record<string, string>;

    public constructor() {
        this.key = '';
        this.hostname = '';
        this.port = '';
        this.user = '';
        this.identityFile = '';
        this.credentials = {};
        this.options = {};
    }


    public static createFromConfig(h: Section): Host {
        const hh = new Host();
        hh.options = {};
        hh.credentials = {};
        hh.key = h.value as string;

        for (const nn of h.config) {
            const node = nn as Line;
            switch (node.type) {
                case LineType.DIRECTIVE:
                    const c = node as Directive;
                    switch (c.param.toLowerCase()) {
                        case 'hostname':
                            hh.hostname = c.value as string;
                            break;
                        case 'port':
                            hh.port = c.value as string;
                            break;
                        case 'user':
                            hh.user = c.value as string;
                            hh.credentials.username = c.value as string;
                            break;
                        case 'identityfile':
                            hh.identityFile = c.value as string;
                            hh.credentials.identityFile = c.value as string;
                            break;
                        default:
                            hh.options[c.param] = c.value as string;
                    }
            }
        }

        return hh
    }
}
