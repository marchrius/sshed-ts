import * as crypto from 'crypto';

const ALGORITHM = 'aes-256-ctr';
const KEY_LENGTH = 32;
const IV_LENGTH = 16;

// package keychain
//
// import (
//     "crypto/aes"
// "crypto/cipher"
// "crypto/md5"
// "crypto/rand"
// "errors"
// "fmt"
// "github.com/boltdb/bolt"
// "io"
// )
//
// var metaKey = []byte("encrypted")
let metaKey: Uint8Array = new Uint8Array([101, 110, 99, 114, 121, 112, 116, 101, 100]);

// func EncryptDatabase(password string) error {
//     mustOpen()
//     defer close()
//
//     records, err := list()
//     if err != nil {
//         return err
//     }
//
//     Password = password
//
//     err = boltdb.Update(func(tx *bolt.Tx) error {
//         ciphertext, err := encrypt([]byte("plaintext"), password)
//         if err != nil {
//             return err
//         }
//
//         b := tx.Bucket(meta)
//         err = b.Put(metaKey, ciphertext)
//
//         return err
//     })
//
//     for key, value := range records {
//         err := Put(key, value)
//         if err != nil {
//             return err
//         }
//     }
//
//     return err
// }

function EncryptDatabase(password: string): void {
    const records = list();
    const ciphertext = encrypt('plaintext', password);
    const b = new Uint8Array();
    b.put(metaKey, ciphertext);
    for (const [key, value] of records) {
        Put(key, value);
    }
}

// func encrypt(plaintext []byte, password string) ([]byte, error) {
//     cKey, err := makeCipherKey([]byte(password))
//     if err != nil {
//         return nil, err
//     }
//
//     block, err := aes.NewCipher(cKey)
//     if err != nil {
//         return nil, err
//     }
//
//     ciphertext := make([]byte, aes.BlockSize+len(plaintext))
//     iv := ciphertext[:aes.BlockSize]
//     if _, err := io.ReadFull(rand.Reader, iv); err != nil {
//         panic(err)
//     }
//
//     stream := cipher.NewCTR(block, iv)
//     stream.XORKeyStream(ciphertext[aes.BlockSize:], plaintext)
//
//     return ciphertext, nil
// }

export function encrypt(plaintext: string, password: string): string {
    const cKey = makeCipherKey(password);
    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv(ALGORITHM, cKey, iv);
    return Buffer.concat([cipher.update(plaintext, 'utf-8'), cipher.final()]).toString('hex') + iv.toString('hex');
}

// func decrypt(ciphertext []byte, password string) ([]byte, error) {
//     cKey, err := makeCipherKey([]byte(password))
//     if err != nil {
//         return nil, err
//     }
//
//     block, err := aes.NewCipher(cKey)
//     if err != nil {
//         return nil, err
//     }
//
//     if len(ciphertext) < aes.BlockSize {
//         return nil, errors.New(fmt.Sprintf("ciphertext too short: %d", len(ciphertext)))
//     }
//     iv := ciphertext[:aes.BlockSize]
//     ciphertext = ciphertext[aes.BlockSize:]
//
//     stream := cipher.NewCTR(block, iv)
//
//     plaintext := make([]byte, len(ciphertext))
//     // XORKeyStream can work in-place if the two arguments are the same.
//     stream.XORKeyStream(plaintext, ciphertext)
//
//     return plaintext, nil
// }

export function decrypt(ciphertext: string, password: string): string {
    const cKey = makeCipherKey(password);
    const iv = Buffer.from(ciphertext.slice(-(IV_LENGTH * 2)), 'hex');
    const content = ciphertext.slice(0, -(IV_LENGTH * 2));
    const decipher = crypto.createDecipheriv(ALGORITHM, cKey, iv);
    return decipher.update(content, 'hex', 'utf-8') + decipher.final('utf-8');
}

// func makeCipherKey(data []byte) ([]byte, error) {
//     hash := md5.New()
//     _, err := hash.Write(data)
//     if err != nil {
//         return nil, err
//     }
//
//     return hash.Sum(nil), nil
// }

function makeCipherKey(data: string): Buffer {
    const hash = crypto.createHash('md5').update(data).digest("hex");
    return crypto.scryptSync(data, hash, KEY_LENGTH); //create key
}
