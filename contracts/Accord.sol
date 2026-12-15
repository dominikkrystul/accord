// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

contract Accord is ReentrancyGuard {
    enum AgreementStatus {
        Created,
        Accepted,
        Funded,
        Submitted,
        Disputed,
        Completed,
        Refunded,
        Cancelled,
        Split
    }

    enum DisputeOutcome {
        AwardClient,
        AwardProvider
    }

    enum TimeoutReason {
        Delivery,
        Review,
        Dispute
    }

    struct Agreement {
        uint256 id;
        string title;
        address client;
        address provider;
        address arbiter;
        uint256 amount;
        bytes32 termsHash;
        bytes32 deliverableHash;
        uint256 deliveryDeadline;
        uint256 reviewDeadline;
        uint256 disputeDeadline;
        AgreementStatus status;
    }

    struct RecipientBalance {
        uint256 claimable;
        uint256 withdrawn;
    }

    struct Escrow {
        uint256 deposited;
        uint256 locked;
        mapping(address => RecipientBalance) recipients;
    }

    error EmptyTitle();
    error ZeroParticipant();
    error DuplicateParticipant();
    error ZeroAmount();
    error ZeroTermsHash();
    error DeliveryDeadlineReached();
    error AgreementNotFound();
    error OnlyProvider();
    error OnlyClient();
    error InvalidStatus();
    error TermsHashMismatch();
    error InvalidFundingAmount();
    error ZeroDeliverableHash();
    error ReviewDeadlineReached();
    error DisputeDeadlineReached();
    error DeadlineNotReached();
    error OnlyArbiter();
    error InvalidSettlement();
    error NothingToWithdraw();
    error WithdrawalFailed();

    event AgreementCreated(
        uint256 indexed id,
        address indexed client,
        address indexed provider,
        address arbiter
    );
    event AgreementAccepted(uint256 indexed id, address indexed provider);
    event AgreementCancelled(uint256 indexed id, address indexed client);
    event AgreementFunded(uint256 indexed id, address indexed client, uint256 amount);
    event DeliverableSubmitted(uint256 indexed id, bytes32 deliverableHash, uint256 reviewDeadline);
    event DisputeRaised(uint256 indexed id, uint256 disputeDeadline);
    event DisputeResolved(uint256 indexed id, DisputeOutcome outcome);
    event TimeoutSettled(
        uint256 indexed id,
        TimeoutReason indexed reason,
        uint256 clientAmount,
        uint256 providerAmount
    );
    event AgreementSettled(
        uint256 indexed id,
        AgreementStatus status,
        uint256 clientAmount,
        uint256 providerAmount
    );
    event FundsWithdrawn(uint256 indexed id, address indexed recipient, uint256 amount);

    uint256 private constant REVIEW_PERIOD = 48 hours;
    uint256 private constant DISPUTE_PERIOD = 72 hours;
    uint256 public agreementCount;
    uint256 public totalOutstandingLiabilities;
    mapping(uint256 => Agreement) private agreements;
    mapping(uint256 => Escrow) private escrows;

    function createAgreement(
        string calldata title,
        address provider,
        address arbiter,
        uint256 amount,
        bytes32 termsHash,
        uint256 deliveryDeadline
    ) external returns (uint256 id) {
        if (bytes(title).length == 0) revert EmptyTitle();
        if (provider == address(0) || arbiter == address(0)) revert ZeroParticipant();
        if (msg.sender == provider || msg.sender == arbiter || provider == arbiter) {
            revert DuplicateParticipant();
        }
        if (amount == 0) revert ZeroAmount();
        if (termsHash == bytes32(0)) revert ZeroTermsHash();
        if (block.timestamp >= deliveryDeadline) revert DeliveryDeadlineReached();

        id = ++agreementCount;
        agreements[id] = Agreement({
            id: id,
            title: title,
            client: msg.sender,
            provider: provider,
            arbiter: arbiter,
            amount: amount,
            termsHash: termsHash,
            deliverableHash: bytes32(0),
            deliveryDeadline: deliveryDeadline,
            reviewDeadline: 0,
            disputeDeadline: 0,
            status: AgreementStatus.Created
        });

        emit AgreementCreated(id, msg.sender, provider, arbiter);
    }

    function acceptAgreement(uint256 id, bytes32 expectedTermsHash) external {
        Agreement storage agreement = requireAgreement(id);
        if (msg.sender != agreement.provider) revert OnlyProvider();
        if (agreement.status != AgreementStatus.Created) revert InvalidStatus();
        if (block.timestamp >= agreement.deliveryDeadline) revert DeliveryDeadlineReached();
        if (expectedTermsHash != agreement.termsHash) revert TermsHashMismatch();

        agreement.status = AgreementStatus.Accepted;
        emit AgreementAccepted(id, msg.sender);
    }

    function cancelAgreement(uint256 id) external {
        Agreement storage agreement = requireAgreement(id);
        if (msg.sender != agreement.client) revert OnlyClient();
        if (
            agreement.status != AgreementStatus.Created &&
            agreement.status != AgreementStatus.Accepted
        ) revert InvalidStatus();

        agreement.status = AgreementStatus.Cancelled;
        emit AgreementCancelled(id, msg.sender);
    }

    function fundAgreement(uint256 agreementId) external payable {
        Agreement storage agreement = requireAgreement(agreementId);
        if (msg.sender != agreement.client) revert OnlyClient();
        if (agreement.status != AgreementStatus.Accepted) revert InvalidStatus();
        if (block.timestamp >= agreement.deliveryDeadline) revert DeliveryDeadlineReached();
        if (msg.value != agreement.amount) revert InvalidFundingAmount();

        Escrow storage escrow = escrows[agreementId];
        escrow.deposited = msg.value;
        escrow.locked = msg.value;
        totalOutstandingLiabilities += msg.value;
        agreement.status = AgreementStatus.Funded;

        emit AgreementFunded(agreementId, msg.sender, msg.value);
    }

    function submitDeliverable(uint256 agreementId, bytes32 deliverableHash) external {
        Agreement storage agreement = requireAgreement(agreementId);
        if (msg.sender != agreement.provider) revert OnlyProvider();
        if (agreement.status != AgreementStatus.Funded) revert InvalidStatus();
        if (block.timestamp >= agreement.deliveryDeadline) revert DeliveryDeadlineReached();
        if (deliverableHash == bytes32(0)) revert ZeroDeliverableHash();

        uint256 reviewDeadline = block.timestamp + REVIEW_PERIOD;
        agreement.deliverableHash = deliverableHash;
        agreement.reviewDeadline = reviewDeadline;
        agreement.status = AgreementStatus.Submitted;

        emit DeliverableSubmitted(agreementId, deliverableHash, reviewDeadline);
    }

    function approveDeliverable(uint256 agreementId) external {
        Agreement storage agreement = requireAgreement(agreementId);
        if (msg.sender != agreement.client) revert OnlyClient();
        if (agreement.status != AgreementStatus.Submitted) revert InvalidStatus();
        if (block.timestamp >= agreement.reviewDeadline) revert ReviewDeadlineReached();

        settleAgreement(agreement, AgreementStatus.Completed, 0);
    }

    function raiseDispute(uint256 agreementId) external {
        Agreement storage agreement = requireAgreement(agreementId);
        if (msg.sender != agreement.client) revert OnlyClient();
        if (agreement.status != AgreementStatus.Submitted) revert InvalidStatus();
        if (block.timestamp >= agreement.reviewDeadline) revert ReviewDeadlineReached();

        uint256 disputeDeadline = block.timestamp + DISPUTE_PERIOD;
        agreement.disputeDeadline = disputeDeadline;
        agreement.status = AgreementStatus.Disputed;
        emit DisputeRaised(agreementId, disputeDeadline);
    }

    function resolveDispute(uint256 agreementId, DisputeOutcome outcome) external {
        Agreement storage agreement = requireAgreement(agreementId);
        if (msg.sender != agreement.arbiter) revert OnlyArbiter();
        if (agreement.status != AgreementStatus.Disputed) revert InvalidStatus();
        if (block.timestamp >= agreement.disputeDeadline) revert DisputeDeadlineReached();

        if (outcome == DisputeOutcome.AwardClient) {
            settleAgreement(agreement, AgreementStatus.Refunded, escrows[agreementId].locked);
        } else {
            settleAgreement(agreement, AgreementStatus.Completed, 0);
        }
        emit DisputeResolved(agreementId, outcome);
    }

    function claimDeliveryRefund(uint256 agreementId) external {
        Agreement storage agreement = requireAgreement(agreementId);
        if (agreement.status != AgreementStatus.Funded) revert InvalidStatus();
        if (block.timestamp < agreement.deliveryDeadline) revert DeadlineNotReached();

        settleTimeout(agreement, AgreementStatus.Refunded, escrows[agreementId].locked, TimeoutReason.Delivery);
    }

    function claimReviewTimeout(uint256 agreementId) external {
        Agreement storage agreement = requireAgreement(agreementId);
        if (agreement.status != AgreementStatus.Submitted) revert InvalidStatus();
        if (block.timestamp < agreement.reviewDeadline) revert DeadlineNotReached();

        settleTimeout(agreement, AgreementStatus.Completed, 0, TimeoutReason.Review);
    }

    function settleExpiredDispute(uint256 agreementId) external {
        Agreement storage agreement = requireAgreement(agreementId);
        if (agreement.status != AgreementStatus.Disputed) revert InvalidStatus();
        if (block.timestamp < agreement.disputeDeadline) revert DeadlineNotReached();

        uint256 clientAmount = escrows[agreementId].locked / 2;
        settleTimeout(agreement, AgreementStatus.Split, clientAmount, TimeoutReason.Dispute);
    }

    function withdraw(uint256 agreementId) external nonReentrant {
        requireAgreement(agreementId);
        RecipientBalance storage balance = escrows[agreementId].recipients[msg.sender];
        uint256 amount = balance.claimable;
        if (amount == 0) revert NothingToWithdraw();

        balance.claimable = 0;
        balance.withdrawn += amount;
        totalOutstandingLiabilities -= amount;

        (bool success, ) = payable(msg.sender).call{value: amount}("");
        if (!success) revert WithdrawalFailed();

        emit FundsWithdrawn(agreementId, msg.sender, amount);
    }

    function getAgreement(uint256 id) external view returns (Agreement memory) {
        return requireAgreement(id);
    }

    function getEscrow(uint256 agreementId) external view returns (uint256 deposited, uint256 locked) {
        requireAgreement(agreementId);
        Escrow storage escrow = escrows[agreementId];
        return (escrow.deposited, escrow.locked);
    }

    function getRecipientBalance(
        uint256 agreementId,
        address recipient
    ) external view returns (uint256 claimable, uint256 withdrawn) {
        requireAgreement(agreementId);
        RecipientBalance storage balance = escrows[agreementId].recipients[recipient];
        return (balance.claimable, balance.withdrawn);
    }

    function requireAgreement(uint256 id) private view returns (Agreement storage agreement) {
        agreement = agreements[id];
        if (agreement.id == 0) revert AgreementNotFound();
    }

    function settleAgreement(
        Agreement storage agreement,
        AgreementStatus finalStatus,
        uint256 clientAmount
    ) private returns (uint256 providerAmount) {
        Escrow storage escrow = escrows[agreement.id];
        uint256 locked = escrow.locked;
        if (locked == 0 || clientAmount > locked) revert InvalidSettlement();

        providerAmount = locked - clientAmount;
        escrow.locked = 0;
        agreement.status = finalStatus;
        if (clientAmount != 0) escrow.recipients[agreement.client].claimable += clientAmount;
        if (providerAmount != 0) escrow.recipients[agreement.provider].claimable += providerAmount;

        emit AgreementSettled(agreement.id, finalStatus, clientAmount, providerAmount);
    }

    function settleTimeout(
        Agreement storage agreement,
        AgreementStatus finalStatus,
        uint256 clientAmount,
        TimeoutReason reason
    ) private {
        uint256 providerAmount = settleAgreement(agreement, finalStatus, clientAmount);
        emit TimeoutSettled(agreement.id, reason, clientAmount, providerAmount);
    }
}
