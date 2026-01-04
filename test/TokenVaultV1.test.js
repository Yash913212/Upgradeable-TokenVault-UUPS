const { expect } = require("chai");
const { ethers, upgrades } = require("hardhat");

describe("TokenVaultV1", function() {
    let token;
    let vault;
    let owner, user;

    const depositFee = 500; // 5%

    beforeEach(async() => {
        [owner, user] = await ethers.getSigners();
        const Mock = await ethers.getContractFactory("MockERC20");
        token = await Mock.deploy("Mock", "MCK", ethers.utils.parseEther("1000000"));

        const Vault = await ethers.getContractFactory("TokenVaultV1");
        vault = await upgrades.deployProxy(Vault, [token.address, owner.address, depositFee], { kind: "uups" });

        await token.connect(owner).transfer(user.address, ethers.utils.parseEther("1000"));
        await token.connect(user).approve(vault.address, ethers.utils.parseEther("1000"));
    });

    it("should initialize with correct parameters", async() => {
        expect(await vault.getDepositFee()).to.equal(depositFee);
        expect(await vault.totalDeposits()).to.equal(0);
        expect(await vault.hasRole(await vault.DEFAULT_ADMIN_ROLE(), owner.address)).to.equal(true);
        expect(await vault.hasRole(await vault.UPGRADER_ROLE(), owner.address)).to.equal(true);
    });

    it("should allow deposits and update balances", async() => {
        const amount = ethers.utils.parseEther("100");
        await vault.connect(user).deposit(amount);
        expect(await vault.balanceOf(user.address)).to.equal(amount.sub(amount.mul(depositFee).div(10000)));
        expect(await vault.totalDeposits()).to.equal(amount.sub(amount.mul(depositFee).div(10000)));
    });

    it("should deduct deposit fee correctly", async() => {
        const amount = ethers.utils.parseEther("1000");
        const fee = amount.mul(depositFee).div(10000);
        await vault.connect(user).deposit(amount);
        const balance = await vault.balanceOf(user.address);
        expect(balance).to.equal(amount.sub(fee));
    });

    it("should allow withdrawals and update balances", async() => {
        const amount = ethers.utils.parseEther("200");
        await vault.connect(user).deposit(amount);
        const credited = amount.sub(amount.mul(depositFee).div(10000));
        await vault.connect(user).withdraw(credited);
        expect(await vault.balanceOf(user.address)).to.equal(0);
        expect(await vault.totalDeposits()).to.equal(0);
    });

    it("should prevent withdrawal of more than balance", async() => {
        const amount = ethers.utils.parseEther("50");
        await vault.connect(user).deposit(amount);
        await expect(vault.connect(user).withdraw(amount)).to.be.revertedWith("insufficient balance");
    });

    it("should prevent reinitialization", async() => {
        await expect(vault.initialize(token.address, owner.address, depositFee)).to.be.reverted;
    });
});