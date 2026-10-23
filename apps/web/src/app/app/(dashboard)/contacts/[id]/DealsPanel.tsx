"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import type { Deal, DealCreateInput, DealDetailsUpdate, MortgageSegment } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { NewDealForm } from "@/components/new-deal-form";
import DealFinancials from "./DealFinancials";

export default function DealsPanel({
  deals,
  contactId,
  create,
  save,
  segments = [],
  lenders = [],
  products = [],
}: {
  deals: Deal[];
  contactId: string;
  create: (data: DealCreateInput) => Promise<boolean>;
  save: (dealId: string, data: DealDetailsUpdate) => Promise<boolean>;
  segments?: MortgageSegment[];
  lenders?: string[];
  products?: string[];
}) {
  const [creating, setCreating] = useState(false);

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-base">Deals</CardTitle>
        <Button variant="outline" size="sm" onClick={() => setCreating(true)}>
          <Plus className="h-4 w-4" /> New deal
        </Button>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {deals.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            No deals yet. Start one with “New deal”.
          </p>
        ) : (
          deals.map((d) => <DealFinancials key={d.id} deal={d} save={save} lenders={lenders} products={products} />)
        )}
      </CardContent>

      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New deal</DialogTitle>
            <DialogDescription>Start a mortgage application for this contact.</DialogDescription>
          </DialogHeader>
          <NewDealForm
            create={create}
            onDone={() => setCreating(false)}
            contactId={contactId}
            segments={segments}
            lenders={lenders}
            products={products}
          />
        </DialogContent>
      </Dialog>
    </Card>
  );
}
