// package keychain
//
// import "fmt"
//
// type ErrNotFound struct {
//     Key string
// }

import {sprintf} from "@app/utils";

export type ErrorNotFound = {
    key: string;
}

// func (err ErrNotFound) Error() string {
//     return fmt.Sprintf("Record for host %s not found", err.Key)
// }

export function error(err: ErrorNotFound): string {
    return sprintf("Record for host %s not found", err.key)
}
