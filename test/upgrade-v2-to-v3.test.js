const { expect } = require("chai");
const { ethers, upgrades } = require("hardhat");

describe("Upgrade V2 to V3", function() {
    let token, vault, owner, user;

    beforeEach(async() => {
        [owner, user] = await ethers.getSigners();
        const Mock = await ethers.getContractFactory("MockERC20");
        token = await Mock.deploy("Mock", "MCK", ethers.utils.parseEther("1000000"));

        const VaultV1 = await ethers.getContractFactory("TokenVaultV1");
        let proxy = await upgrades.deployProxy(VaultV1, [token.address, owner.address, 0], { kind: "uups" });

        const VaultV2 = await ethers.getContractFactory("TokenVaultV2");
        proxy = await upgrades.upgradeProxy(proxy.address, VaultV2);
        await proxy.initializeV2(owner.address);

        vault = proxy;

        await token.connect(owner).transfer(user.address, ethers.utils.parseEther("1000"));
        await token.connect(user).approve(vault.address, ethers.utils.parseEther("1000"));
        await vault.connect(user).deposit(ethers.utils.parseEther("500"));
        await vault.connect(owner).setYieldRate(100);
    });

    async function upgradeToV3() {
        const VaultV3 = await ethers.getContractFactory("TokenVaultV3");
        vault = await upgrades.upgradeProxy(vault.address, VaultV3);
        await vault.initializeV3(0);
        return vault;
    }

    it("should preserve all V2 state after upgrade", async() => {
        await upgradeToV3();
        expect(await vault.balanceOf(user.address)).to.equal(ethers.utils.parseEther("500"));
        expect(await vault.totalDeposits()).to.equal(ethers.utils.parseEther("500"));
        expect(await vault.getYieldRate()).to.equal(100);
    });

    it("should allow setting withdrawal delay", async() => {
        await upgradeToV3();
        await vault.connect(owner).setWithdrawalDelay(3600);
        expect(await vault.getWithdrawalDelay()).to.equal(3600);
    });

    it("should handle withdrawal requests correctly", async() => {
        await upgradeToV3();
        await vault.connect(owner).setWithdrawalDelay(60);
        const tx = await vault.connect(user).requestWithdrawal(ethers.utils.parseEther("100"));
        const block = await ethers.provider.getBlock(tx.blockNumber);
        const [amount, requestTime] = await vault.getWithdrawalRequest(user.address);
        expect(amount).to.equal(ethers.utils.parseEther("100"));
        expect(requestTime).to.equal(block.timestamp);
    });

    it("should enforce withdrawal delay", async() => {
        await upgradeToV3();
        await vault.connect(owner).setWithdrawalDelay(3600);
        // Fund vault for yield
        await token.connect(owner).transfer(vault.address, ethers.utils.parseEther("100"));
        await vault.connect(user).requestWithdrawal(ethers.utils.parseEther("100"));
        await expect(vault.connect(user).executeWithdrawal()).to.be.revertedWith("delay not passed");
        await ethers.provider.send("evm_increaseTime", [3600]);
        await ethers.provider.send("evm_mine", []);
        await vault.connect(user).executeWithdrawal();
    });

    it("should allow emergency withdrawals", async() => {
        await upgradeToV3();
        // Fund vault for any yield
        await token.connect(owner).transfer(vault.address, ethers.utils.parseEther("100"));
        const withdrawn = await vault.connect(user).callStatic.emergencyWithdraw();
        await vault.connect(user).emergencyWithdraw();
        expect(withdrawn).to.equal(ethers.utils.parseEther("500"));
        expect(await vault.balanceOf(user.address)).to.equal(0);
    });

    it("should prevent premature withdrawal execution", async() => {
        await upgradeToV3();
        await vault.connect(owner).setWithdrawalDelay(7200);
        await vault.connect(user).requestWithdrawal(ethers.utils.parseEther("50"));
        await expect(vault.connect(user).executeWithdrawal()).to.be.revertedWith("delay not passed");
    });
});