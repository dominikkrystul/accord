const { verifyNetwork } = require("./local-network");

verifyNetwork().catch((error) => {
  console.error("Expected compatible local Ganache at 127.0.0.1:8545.", error.message);
  process.exitCode = 1;
});
