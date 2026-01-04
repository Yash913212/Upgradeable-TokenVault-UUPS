const { ethers, upgrades } = require("hardhat");

async function main() {
    const proxyAddress = process.env.PROXY_ADDRESS;
    if (!proxyAddress) throw new Error("PROXY_ADDRESS env var required");

    const pauser = process.env.PAUSER || (await ethers.getSigners())[0].address;

    const VaultV2 = await ethers.getContractFactory("TokenVaultV2");
    const upgraded = await upgrades.upgradeProxy(proxyAddress, VaultV2);
    console.log("Upgraded proxy to V2 at", upgraded.address);

    const tx = await upgraded.initializeV2(pauser);
    await tx.wait();
    console.log("Initialized V2 with pauser", pauser);
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});