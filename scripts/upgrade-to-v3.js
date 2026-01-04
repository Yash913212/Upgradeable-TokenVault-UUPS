const { ethers, upgrades } = require("hardhat");

async function main() {
    const proxyAddress = process.env.PROXY_ADDRESS;
    if (!proxyAddress) throw new Error("PROXY_ADDRESS env var required");

    const delaySeconds = Number(process.env.WITHDRAWAL_DELAY || 0);

    const VaultV3 = await ethers.getContractFactory("TokenVaultV3");
    const upgraded = await upgrades.upgradeProxy(proxyAddress, VaultV3);
    console.log("Upgraded proxy to V3 at", upgraded.address);

    const tx = await upgraded.initializeV3(delaySeconds);
    await tx.wait();
    console.log("Initialized V3 with withdrawal delay", delaySeconds, "seconds");
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});