"use client";

import { useState } from "react";
import { AdminArtworksManager } from "@/components/AdminArtworksManager";
import { AdminCommerceManager } from "@/components/AdminCommerceManager";
import { AdminIntegratedOrdersPanel } from "@/components/AdminIntegratedOrdersPanel";

export function AdminWorkspace() {
  const [syncVersion, setSyncVersion] = useState(0);

  const notifyCrossChange = () => {
    setSyncVersion((prev) => prev + 1);
  };

  return (
    <>
      <AdminArtworksManager
        refreshTrigger={syncVersion}
        onDataChanged={notifyCrossChange}
      />
      <AdminCommerceManager
        refreshTrigger={syncVersion}
        onDataChanged={notifyCrossChange}
      />
      <AdminIntegratedOrdersPanel refreshTrigger={syncVersion} />
    </>
  );
}
