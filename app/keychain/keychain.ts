import {Database} from 'sqlite3';

// package keychain
//
// import (
//     "bytes"
// "encoding/gob"
// "github.com/boltdb/bolt"
// "time"
// )
//
// var Bootstrapped bool
let Bootstrapped: boolean;

// var keys = []byte("keys")
// var meta = []byte("meta")
//
// var path string
let path: string | undefined = undefined;
// var Password string
let Password: string;

// var Encrypted bool
let Encrypted: boolean = false;

// var boltdb *bolt.DB
let instancedb: Database | undefined = undefined;

// type Record struct {
//     Password   string
//     PrivateKey string
// }
export class Record {
    public Password: string;
    public PrivateKey: string;

    public constructor() {
        this.Password = '';
        this.PrivateKey = '';
    }
}

// func Open(p string) error {
//     path = p
//
//     err := open()
//     if err != nil {
//         return err
//     }
//     defer close()
//
//     err = boltdb.Update(func(tx *bolt.Tx) error {
//         _, err := tx.CreateBucket(keys)
//         if err != nil {
//             if err == bolt.ErrBucketExists {
//                 Bootstrapped = true
//             } else {
//                 return err
//             }
//         }
//
//         if Bootstrapped == false {
//             _, err = tx.CreateBucketIfNotExists(meta)
//             if err != nil {
//                 return err
//             }
//         }
//
//         return nil
//     })
//     if err != nil {
//         return err
//     }
//
//     err = boltdb.View(func(tx *bolt.Tx) error {
//         b := tx.Bucket(meta)
//         v := b.Get(metaKey)
//         if v != nil && string(v) != "plaintext" {
//             Encrypted = true
//         }
//         return nil
//     })
//
//     return err
// }

export function Open(p: string): Error | Promise<Error> {
    path = p
    const err = open();
    if (err != null) {
        return err;
    }

    // defer close()
    // err = boltdb.Update(func(tx *bolt.Tx) error {
    //     _, err := tx.CreateBucket(keys)
    //     if err != nil {
    //         if err == bolt.ErrBucketExists {
    //             Bootstrapped = true
    //         } else {
    //             return err
    //         }
    //     }
    //     if Bootstrapped == false {
    //         _, err = tx.CreateBucketIfNotExists(meta)
    //         if err != nil {
    //             return err
    //         }
    //     }
    //     return nil
    // })
    // if err != nil {
    //     return err
    // }
    // err = boltdb.View(func(tx *bolt.Tx) error {
    //     b := tx.Bucket(meta)
    //     v := b.Get(metaKey)
    //     if v != nil && string(v) != "plaintext" {
    //         Encrypted = true
    //     }
    //     return nil
    // })
    return err
}

// func Get(host string) (k *Record, err error) {
//     mustOpen()
//     defer close()
//
//     k = &Record{}
//     err = boltdb.View(func(tx *bolt.Tx) error {
//         b := tx.Bucket(keys)
//         value := b.Get([]byte(host))
//         if value == nil {
//             return ErrNotFound{Key: host}
//         }
//
//         err = unmarshal(value, k)
//
//         return err
//     })
//
//     return k, err
// }
//
// func Put(key string, record *Record) error {
//     mustOpen()
//     defer close()
//
//     err := boltdb.Update(func(tx *bolt.Tx) error {
//         b := tx.Bucket(keys)
//         data, err := marshal(record)
//         if err != nil {
//             return err
//         }
//         err = b.Put([]byte(key), data)
//
//         return err
//     })
//
//     return err
// }

async function Put(key: string, record: Record): Promise<Error | null> {
    await mustOpen();
    return new Promise<Error | null>((resolve, reject) => {
        instancedb?.run(`INSERT INTO keys (key, password, privatekey) VALUES (?, ?, ?)`, [key, record.Password, record.PrivateKey], (err) => {
            if (err) {
                reject(err);
            } else {
                resolve(null);
            }
        });
    });
}

// func Remove(key string) error {
//     mustOpen()
//     defer close()
//
//     err := boltdb.Update(func(tx *bolt.Tx) error {
//         b := tx.Bucket(keys)
//         err := b.Delete([]byte(key))
//
//         return err
//     })
//
//     return err
// }

async function Remove(key: string): Promise<Error | null> {
    await mustOpen();
    return new Promise<Error | null>((resolve, reject) => {
        instancedb?.run(`DELETE FROM keys WHERE key = ?`, [key], (err) => {
            if (err) {
                reject(err);
            } else {
                resolve(null);
            }
        });
    });
}

// func list() (records map[string]*Record, err error) {
//     mustOpen()
//     defer boltdb.Close()
//
//     records = make(map[string]*Record)
//     err = boltdb.View(func(tx *bolt.Tx) error {
//         // Assume bucket exists and has keys
//         b := tx.Bucket(keys)
//
//         c := b.Cursor()
//
//         for k, v := c.First(); k != nil; k, v = c.Next() {
//             var srv = &Record{}
//             err = unmarshal(v, srv)
//             if err != nil {
//                 return err
//             }
//             records[string(k)] = srv
//         }
//
//         return nil
//     })
//
//     return records, err
// }
//
// func close() error {
//     if boltdb == nil {
//         return nil
//     }
//
//     err := boltdb.Close()
//     if err != nil {
//         return err
//     }
//
//     boltdb = nil
//
//     return nil
// }

async function close() {
    return new Promise<Error | null>((resolve, reject) => {
        if (!instancedb) {
            resolve(null);
            return;
        }

        instancedb.close((err) => {
            if (err) {
                reject(err);
            } else {
                instancedb = undefined;
                resolve(null);
            }
        });
    });
}

// func open() error {
//     var err error
//     boltdb, err = bolt.Open(path, 0600, &bolt.Options{Timeout: 1 * time.Second})
//
//     return err
// }

function open() {
    return new Promise<Error | null>((resolve, reject) => {
        if (path === undefined) {
            reject(new Error("Path not defined"));
        } else {
            let err: Error | null = null;

            instancedb = new Database(path, 0o600, (_err) => {
                if (_err) {
                    reject(_err);
                } else {
                    resolve(_err);
                }
            });

            if (!instancedb) {
                err = new Error("Database not opened");
            }

            if (err) {
                reject(err);
            } else {
                resolve(err);
            }
        }
    });
}

// func mustOpen() {
//     if boltdb == nil {
//         err := open()
//         if err != nil {
//             panic(err)
//         }
//     }
// }

async function mustOpen() {
    if (!instancedb) {
        const err = await open();
        if (err) {
            panic(err)
        }
    }
}

// func marshal(v interface{}) ([]byte, error) {
//     var b bytes.Buffer
//     enc := gob.NewEncoder(&b)
//     err := enc.Encode(v)
//     if err != nil {
//         return nil, err
//     }
//     data := b.Bytes()
//
//     if Encrypted == true {
//         data, err = encrypt(data, Password)
//         if err != nil {
//             return nil, err
//         }
//     }
//
//     return data, nil
// }

function marshal(v: Record): Promise<Error | Buffer> {
    return new Promise<Error | Buffer>((resolve, reject) => {
        const b = Buffer.from(JSON.stringify(v));
        if (Encrypted === true) {
            // data, err = encrypt(data, Password)
            // if err != nil {
            //     return nil, err
            // }
            reject(new Error("Not implemented"));
        } else {
            resolve(b);
        }
    });
}

// func unmarshal(b []byte, v interface{}) error {
//     var err error
//     if Encrypted == true {
//         b, err = decrypt(b, Password)
//         if err != nil {
//             return err
//         }
//     }
//
//     r := bytes.NewReader(b)
//     dec := gob.NewDecoder(r)
//     return dec.Decode(v)
// }

function unmarshal(b: Buffer): Promise<Error | Record> {
    return new Promise<Error | Record>((resolve, reject) => {
        if (Encrypted) {
            // b, err = decrypt(b, Password)
            // if err != nil {
            //     return err
            // }
            reject(new Error("Not implemented"));
            return;
        }
        const v = JSON.parse(b.toString()) as Record;
        resolve(v);
    });
}
