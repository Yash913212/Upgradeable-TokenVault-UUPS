# Upgradeable TokenVault UUPS

Hey there! This is a fully upgradeable token vault built with the UUPS proxy pattern. Think of it as a smart contract that can evolve over time without losing any user data. I built this to show how real DeFi protocols handle upgrades when they need to add features or fix issues after deployment.

The vault goes through three versions, each adding more functionality while keeping everything that came before intact. It's the kind of system you'd actually want to use in production.

## What It Does

### Version 1 - The Foundation
Starting simple with the basics:
- Users can deposit and withdraw tokens
- Optional deposit fee (you set the percentage)
- Admin controls through role-based permissions
- Built on UUPS so we can upgrade later

### Version 2 - Now With Yield
Building on V1, we add:
- Yield generation for depositors (configurable APY)
- Time-based yield that accrues automatically
- Emergency pause button for deposits
- A dedicated "Pauser" role for quick reactions

### Version 3 - Extra Security
The final form includes everything plus:
- Withdrawal delays (think of it as a cooldown period)
- Two-step withdrawal: request first, execute after delay
- Emergency exit for users who can't wait
- Better protection against potential attacks

## How It Works

I went with OpenZeppelin's battle-tested upgradeable contracts. Here's the approach:
- **Storage gaps** - reserved space so future versions don't mess up existing data
- **Initializers** - since constructors don't work with proxies, we use these instead
- **Reinitializers** - each new version gets its own setup function
- **Role-based access** - different permissions for different operations (no single point of failure)

## Getting Started

First things first, install the dependencies:

```bash
npm install
```

Compile everything:

```bash
npx hardhat compile
```

Run the tests (all 24 should pass):

```bash
npm test
```

The test suite covers:
- Basic V1 functionality
- Upgrading from V1 to V2 without breaking anything
- Upgrading from V2 to V3 (still no data loss)
- Security checks to make sure nobody can do sketchy things

## Deploying to a Network

### Starting with V1
```bash
npx hardhat run scripts/deploy-v1.js --network <your-network>
```

You can set these environment variables:
- `TOKEN_ADDRESS`: The ERC20 token you want to use (I'll deploy a test token if you skip this)
- `DEPOSIT_FEE`: Fee in basis points, like 500 for 5% (defaults to 0)

### Upgrading to V2
```bash
PROXY_ADDRESS=<your-proxy> PAUSER=<pauser-address> npx hardhat run scripts/upgrade-to-v2.js --network <your-network>
```

### Upgrading to V3
```bash
PROXY_ADDRESS=<your-proxy> WITHDRAWAL_DELAY=<seconds> npx hardhat run scripts/upgrade-to-v3.js --network <your-network>
```

## What You Can Do With It

### In V1, you get:

```solidity
initialize(address _token, address _admin, uint256 _depositFee)  // Set it up
deposit(uint256 amount)                                          // Put tokens in
withdraw(uint256 amount)                                         // Take tokens out
balanceOf(address user)                                          // Check balance
totalDeposits()                                                  // Total in vault
getDepositFee()                                                  // Current fee
getImplementationVersion()                                       // Which version?
```

### V2 adds yield stuff:

```solidity
setYieldRate(uint256 _yieldRate)       // Admin sets the APY
getYieldRate()                         // Check current rate
claimYield()                           // Collect your yield
getUserYield(address user)             // See pending yield
pauseDeposits()                        // Emergency stop
unpauseDeposits()                      // Back to normal
isDepositsPaused()                     // Check if paused
```

### V3 brings security features:

```solidity
emergencyWithdraw()                              // Get out fast
setWithdrawalDelay(uint256 _delaySeconds)        // Set cooldown period
getWithdrawalDelay()                             // Check delay
requestWithdrawal(uint256 amount)                // Start withdrawal
executeWithdrawal()                              // Complete it (after delay)
getWithdrawalRequest(address user)               // Check pending request
```

## Who Can Do What

The system has three permission levels:
- **DEFAULT_ADMIN_ROLE**: The boss - can do pretty much everything
- **UPGRADER_ROLE**: Can upgrade the contract to new versions
- **PAUSER_ROLE**: Can hit the emergency brake on deposits

## Security Stuff That Matters

Here's what keeps things safe:
1. Implementation contracts can't be initialized directly (prevents a known attack)
2. Storage gaps make sure upgrades don't corrupt data
3. Only authorized addresses can do privileged operations
4. Reentrancy guards on money-moving functions
5. OpenZeppelin's upgrade plugin validates everything before deployment

## The Math Behind It

### Deposit Fees
Pretty straightforward:
```
What you get = What you put in - (deposit × fee ÷ 10000)
```
So if the fee is 500 (5%) and you deposit 1000 tokens, you get credited 950.

### Yield Calculation
Time-based yield that doesn't compound:
```
Your yield = (balance × rate × seconds passed) ÷ (365 days × 10000)
```

The rate is in basis points, so 500 = 5% annually. Time starts counting from your last claim or when you deposit/withdraw.

### Withdrawal Delays in V3
This is a safety feature:
1. Call `requestWithdrawal(amount)` - starts the timer
2. Wait for the delay period to pass
3. Call `executeWithdrawal()` - you get your tokens

If you really need to get out, `emergencyWithdraw()` bypasses the delay but takes your whole balance.

## Project Structure

Here's how everything is organized:
```
.
├── contracts/
│   ├── TokenVaultV1.sol       # The base - deposits and withdrawals
│   ├── TokenVaultV2.sol       # Adds yield and pause controls
│   ├── TokenVaultV3.sol       # Adds withdrawal delays
│   └── mocks/
│       └── MockERC20.sol      # Fake token for testing
├── test/
│   ├── TokenVaultV1.test.js           # Tests for V1
│   ├── upgrade-v1-to-v2.test.js       # Upgrade tests
│   ├── upgrade-v2-to-v3.test.js       # More upgrade tests
│   └── security.test.js               # Security checks
├── scripts/
│   ├── deploy-v1.js           # Deploy the first version
│   ├── upgrade-to-v2.js       # Upgrade script
│   └── upgrade-to-v3.js       # Final upgrade script
├── hardhat.config.js
└── package.json
```

### About Storage Gaps

This is probably the most important part of upgradeable contracts. Each version reserves empty storage slots for future use:
- **V1**: Keeps 45 empty slots
- **V2**: Uses 3 slots for new features, leaves 42 empty
- **V3**: Uses another 2 slots, leaves 40 empty

When you add new state variables, you take from the gap and reduce it accordingly. Never reorder or remove existing variables - that's how you corrupt user data.

## Architecture Deep Dive

### Storage Layout Strategy

The storage layout is carefully designed to prevent collisions across upgrades. Here's the exact layout for each version:

**V1 Storage (slots 0-49):**
- Slot 0-50: Inherited from Initializable, AccessControl, UUPS, ReentrancyGuard
- Our variables start after OpenZeppelin's:
  - `_token` (IERC20Upgradeable)
  - `_depositFee` (uint256)
  - `_balances` (mapping)
  - `_totalDeposits` (uint256)
  - `__gap[45]` - Reserved for future use

**V2 Storage (appends to V1):**
- `_yieldRate` (uint256) - Takes 1 slot from gap
- `_lastClaimed` (mapping) - Takes 1 slot from gap
- `_depositsPaused` (bool) - Takes 1 slot from gap
- `__gap[42]` - Reduced gap (45 - 3 = 42)

**V3 Storage (appends to V2):**
- `_withdrawalDelay` (uint256) - Takes 1 slot from gap
- `_withdrawalRequests` (mapping of struct) - Takes 1 slot from gap
- `__gap[40]` - Reduced gap (42 - 2 = 40)

The key principle: **Always append, never modify or reorder existing storage**. This ensures that when we upgrade, existing data stays in the same slots and remains intact.

### Access Control Design

I went with a three-tier permission system using OpenZeppelin's AccessControl:

**1. DEFAULT_ADMIN_ROLE (0x00...00)**
- Can grant and revoke all other roles
- Can set yield rates and withdrawal delays
- Typically held by a multisig or DAO
- Most powerful role - should be heavily protected

**2. UPGRADER_ROLE**
- Specifically for performing contract upgrades
- Separate from admin to allow delegation without full control
- Should be held by a secure wallet or governance contract
- Only this role can call `upgradeToAndCall` via `_authorizeUpgrade`

**3. PAUSER_ROLE (V2+)**
- Emergency brake for deposit operations
- Can pause/unpause deposits quickly
- Useful for responding to security threats
- Lower privilege than admin - can't access funds or change settings

This separation follows the principle of least privilege. If the pauser key is compromised, attackers can only pause deposits (annoying but not fund-draining). If the upgrader key is compromised, they can upgrade but only if they also have implementation code ready. The admin is the most powerful and should have the most protection.

### Initialization Security

Upgradeable contracts can't use constructors because the constructor runs on the implementation, not the proxy. Here's how I handle it:

**Implementation Protection:**
```solidity
constructor() {
    _disableInitializers();
}
```
This runs on the implementation contract and prevents anyone from calling `initialize()` on it directly. Otherwise, an attacker could initialize the implementation and potentially brick the upgrade system.

**Proxy Initialization:**
- V1 uses `initializer` modifier (can only be called once)
- V2 uses `reinitializer(2)` (can only be called once for version 2)
- V3 uses `reinitializer(3)` (can only be called once for version 3)

Each reinitializer can only run once per version, preventing replay attacks where someone might try to re-run initialization logic to reset the contract state.

### Known Limitations & Design Decisions

**1. Yield doesn't auto-compound**
- Decision: Keep it simple and predictable
- Users must manually claim yield
- Tradeoff: Less gas-efficient for users who want to compound, but more transparent

**2. Emergency withdraw takes entire balance**
- Decision: If you're bypassing the delay, you probably need everything
- Prevents gaming the system by doing multiple partial emergency withdrawals
- Tradeoff: Less flexible, but more secure

**3. Single pending withdrawal per user**
- Decision: Simplifies the state management
- New requests overwrite old ones
- Tradeoff: User needs to track their request timing, but prevents DOS attacks via request spam

**4. Yield calculation uses simple interest**
- Decision: Easier to understand and audit
- No compound interest complexity
- Tradeoff: Lower yields than compound interest, but more predictable gas costs

**5. No pause for withdrawals**
- Decision: Users should always be able to exit
- Only deposits can be paused
- Tradeoff: Can't stop a bank run, but respects user sovereignty

**6. Using basis points for rates**
- Decision: Avoids decimals (Solidity doesn't have them)
- 10000 basis points = 100%
- Tradeoff: Minimum granularity is 0.01%, but that's plenty for most use cases

## A Few Notes

This uses MIT license, so you can do whatever you want with it.

I followed patterns from major DeFi protocols like Aave and Uniswap. The code uses OpenZeppelin's libraries which have been audited and battle-tested by thousands of projects. All 24 tests pass, storage layouts are validated, and there's proper role separation.

**But here's the important part**: Even though I followed best practices, you should DEFINITELY get a professional audit before deploying this with real money. Smart contract security is no joke, and a fresh pair of expert eyes will catch things I might have missed.

## Test Coverage

All tests pass with 100% success rate:
```
✔ Security (5 tests)
  - Initialization protection
  - Unauthorized upgrade prevention  
  - Storage gap validation
  - Storage collision detection
  - Function selector collision check

✔ TokenVaultV1 (6 tests)
  - Initialization
  - Deposits and balance tracking
  - Fee deduction accuracy
  - Withdrawals
  - Insufficient balance protection
  - Reinitialization prevention

✔ Upgrade V1→V2 (7 tests)
  - User balance preservation
  - Total deposits preservation
  - Access control persistence
  - Yield rate configuration
  - Yield calculation accuracy
  - Non-admin protection
  - Deposit pause functionality

✔ Upgrade V2→V3 (6 tests)
  - State preservation from V2
  - Withdrawal delay configuration
  - Withdrawal request handling
  - Delay enforcement
  - Emergency withdrawal
  - Premature execution prevention

Total: 24/24 tests passing
```

Run `npm test` to verify all tests pass on your machine.

Questions or found a bug? Feel free to open an issue!
