import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import { ContactUnlockGate } from "./ContactUnlockGate";
import { FairUseBanner } from "./FairUseBanner";

describe("ContactUnlockGate & FairUseBanner components", () => {
  it("renders masked contact state with 'Unlock Contact (1 Credit)' CTA when subscribed and canUnlock", () => {
    const handleUnlock = jest.fn();
    render(
      <ContactUnlockGate
        displayName="Kumasi Agro Exports Ltd"
        subtitle="Verified Exporter • Ghana"
        isSubscribed={true}
        canUnlock={true}
        remainingQuota={8}
        onUnlock={handleUnlock}
      />,
    );

    expect(screen.getByText("Kumasi Agro Exports Ltd")).toBeInTheDocument();
    expect(screen.getByText("Contact Locked")).toBeInTheDocument();

    const unlockBtn = screen.getByRole("button", {
      name: /Unlock Contact \(1 Credit\)/i,
    });
    expect(unlockBtn).toBeInTheDocument();
    fireEvent.click(unlockBtn);
    expect(handleUnlock).toHaveBeenCalledTimes(1);
  });

  it("renders 'Upgrade Plan' CTA when user is not subscribed or cannot unlock", () => {
    const handleUpgrade = jest.fn();
    render(
      <ContactUnlockGate
        displayName="Lagos Commodities Group"
        isSubscribed={false}
        canUnlock={false}
        onUpgrade={handleUpgrade}
      />,
    );

    const upgradeBtn = screen.getByRole("button", { name: /Upgrade Plan/i });
    expect(upgradeBtn).toBeInTheDocument();
    fireEvent.click(upgradeBtn);
    expect(handleUpgrade).toHaveBeenCalledTimes(1);
  });

  it("reveals full contact details when unlockedContact is provided", () => {
    render(
      <ContactUnlockGate
        displayName="Kumasi Agro Exports Ltd"
        unlockedContact={{
          targetUserId: "00000000-0000-0000-0000-000000000001",
          fullName: "Kwame Mensah",
          email: "kwame@kumasiagro.gh",
          phone: "+233240000001",
          businessName: "Kumasi Agro Exports Ltd",
          businessEmail: "trade@kumasiagro.gh",
          contactPhone: "+233322000099",
          businessAddress: "Plot 14 Industrial Area, Kumasi, Ghana",
          alreadyUnlocked: false,
          dailyUnlocksUsed: 2,
          dailyUnlockBlockAt: 20,
          remainingQuota: 18,
        }}
      />,
    );

    expect(screen.getByText("Contact Unlocked")).toBeInTheDocument();
    expect(screen.getByText("kwame@kumasiagro.gh")).toBeInTheDocument();
    expect(screen.getByText("+233240000001")).toBeInTheDocument();
    expect(screen.getByText("trade@kumasiagro.gh")).toBeInTheDocument();
    expect(screen.getByText("+233322000099")).toBeInTheDocument();
    expect(
      screen.getByText("Plot 14 Industrial Area, Kumasi, Ghana"),
    ).toBeInTheDocument();
  });

  it("renders FairUseBanner warning and blocked variants with dailyUnlocksUsed / dailyUnlockBlockAt", () => {
    const { rerender } = render(
      <FairUseBanner
        variant="warning"
        fairUseWarning="You have unlocked 12 contacts today. High daily usage is monitored under our Fair-Use Policy."
        dailyUnlocksUsed={12}
        dailyUnlockBlockAt={20}
      />,
    );

    expect(screen.getByText(/12 \/ 20/)).toBeInTheDocument();
    expect(
      screen.getByText(/High daily usage is monitored/i),
    ).toBeInTheDocument();

    rerender(
      <FairUseBanner
        variant="blocked"
        dailyUnlocksUsed={20}
        dailyUnlockBlockAt={20}
      />,
    );

    expect(screen.getByText(/20 \/ 20/)).toBeInTheDocument();
    expect(screen.getByText(/Daily Unlock Limit Reached/i)).toBeInTheDocument();
  });
});
