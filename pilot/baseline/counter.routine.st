(* Synthetic counter counter-r01; for simulator review only. *)
(* Initialise Total to 0, PreviousEvent and SeenScan to FALSE per trace. *)
IF ResetReq THEN
    Total := 0;
ELSIF Productive AND EventIn AND NOT PreviousEvent THEN
    IF Total < 3 THEN
        Total := Total + 1;
    END_IF;
END_IF;
PreviousEvent := EventIn;
SeenScan := TRUE;
