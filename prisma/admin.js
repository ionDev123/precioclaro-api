"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const client_1 = require("@prisma/client");
const node_crypto_1 = require("node:crypto");
const prisma = new client_1.PrismaClient();
const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD;
async function hashPassword(value) {
    const salt = (0, node_crypto_1.randomBytes)(16);
    const key = await new Promise((resolve, reject) => {
        (0, node_crypto_1.scrypt)(value, salt, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (error, derivedKey) => {
            if (error)
                reject(error);
            else
                resolve(derivedKey);
        });
    });
    return `scrypt$32768$8$1$${salt.toString('hex')}$${key.toString('hex')}`;
}
async function main() {
    try {
        if (!email || !password || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 12 || password.length > 1024) {
            throw new Error('Define ADMIN_EMAIL válido y ADMIN_PASSWORD con 12 a 1024 caracteres usando el gestor de secretos.');
        }
        const passwordHash = await hashPassword(password);
        const user = await prisma.user.upsert({
            where: { email },
            create: { email, passwordHash, role: 'owner' },
            update: { passwordHash, role: 'owner' },
        });
        await prisma.session.deleteMany({ where: { userId: user.id } });
        console.info(`Cuenta propietaria creada o actualizada para ${email}. Se revocaron sus sesiones anteriores.`);
    }
    catch (error) {
        console.error(error instanceof Error ? error.message : 'No se pudo actualizar la cuenta propietaria.');
        process.exitCode = 1;
    }
    finally {
        await prisma.$disconnect();
    }
}
void main();
//# sourceMappingURL=admin.js.map