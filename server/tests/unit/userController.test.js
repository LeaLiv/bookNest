// Debug test helper
console.log('Test file running');

import { jest } from '@jest/globals';

const mockBcrypt = {
    hash: jest.fn(),
    compare: jest.fn(),
};

const mockJwt = {
    sign: jest.fn(),
};

const mockSupabaseInstance = {
    from: jest.fn(),
};

// Use unstable_mockModule for ESM mocking
jest.unstable_mockModule('bcrypt', () => ({
    default: mockBcrypt,
}));

jest.unstable_mockModule('jsonwebtoken', () => ({
    default: mockJwt,
}));

jest.unstable_mockModule('@supabase/supabase-js', () => ({
    createClient: jest.fn(() => mockSupabaseInstance),
}));

// Import the module under test dynamically AFTER mocking
const userController = await import('../../controllers/userController.js');


describe('User Controller', () => {
    let req, res, next;

    beforeEach(() => {
        req = {
            body: {},
        };
        res = {
            json: jest.fn(),
            status: jest.fn().mockReturnThis(),
        };
        next = jest.fn();
        jest.clearAllMocks();
    });

    describe('register', () => {
        it('should throw error if fields are missing', async () => {
            req.body = { email: 'test@example.com' }; // Missing name, password

            await userController.register(req, res, next);

            expect(next).toHaveBeenCalledWith(expect.any(Error));
            expect(next.mock.calls[0][0].message).toContain('required');
        });

        it('should register a new user', async () => {
            req.body = {
                email: 'new@example.com',
                password: 'Password1!',
                name: 'New User'
            };

            const selectMock = jest.fn();
            const eqMock = jest.fn();
            const singleMock = jest.fn();
            const insertMock = jest.fn();

            mockSupabaseInstance.from.mockImplementation((table) => {
                // console.log(`Supabase .from('${table}') called`);
                return {
                    select: selectMock,
                    insert: insertMock,
                    eq: eqMock,
                    single: singleMock,
                    update: jest.fn().mockReturnThis(),
                };
            });

            // Chain 1: Check existing
            // .select("*").eq("email", email).single()

            // Chain 2: Insert
            // .insert([...]).select().single()

            selectMock.mockImplementation((args) => {
                // console.log(`Supabase .select(${JSON.stringify(args)}) called`);
                return {
                    eq: eqMock, // For chain 1
                    single: singleMock, // For chain 2 (after insert().select())
                };
            });

            eqMock.mockImplementation((field, value) => {
                // console.log(`Supabase .eq('${field}', '${value}') called`);
                return {
                    single: singleMock // For chain 1
                };
            });

            insertMock.mockImplementation((data) => {
                // console.log(`Supabase .insert(${JSON.stringify(data)}) called`);
                return {
                    select: selectMock // For chain 2
                };
            });

            // Return values for single()
            singleMock
                .mockResolvedValueOnce({ data: null, error: null }) // check existing (chain 1)
                .mockResolvedValueOnce({
                    data: { _id: '123', email: 'new@example.com', name: 'New User', auth_provider: 'local' },
                    error: null
                }); // insert result (chain 2)

            mockBcrypt.hash.mockResolvedValue('hashed_password');
            mockJwt.sign.mockReturnValue('mock_token');

            try {
                await userController.register(req, res, next);
            } catch (e) {
                console.error("Caught error in test:", e);
            }

            expect(mockBcrypt.hash).toHaveBeenCalledWith('Password1!', 12);
            expect(res.json).toHaveBeenCalledWith({
                success: true,
                token: 'mock_token',
                user: expect.objectContaining({ email: 'new@example.com' })
            });
        });
    });
});
