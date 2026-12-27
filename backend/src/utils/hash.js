import crypto from 'crypto'

export default function hash(password){
    const result = crypto.createHash("sha256").update(password).digest("hex")

    return result
}