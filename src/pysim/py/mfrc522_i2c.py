# 화면 속 보드의 카드 리더기 (mfrc522_i2c 의 mfrc522). 리더기에 댄 카드 번호를 화면에서 받아 온다.
import __pysim__ as _p


class _Uid:
    def __init__(self):
        self.uidByte = [0] * 10
        self.size = 0
        self.sak = 0


class mfrc522:
    def __init__(self, scl_, sda_, addr_):
        self.uid = _Uid()
        _p.watch("card")

    def _card(self):
        v = _p.get("card", "")
        return [int(x) for x in v.split(",")] if v else None

    def PCD_Init(self):
        pass

    def PICC_IsNewCardPresent(self):
        return self._card() is not None

    def PICC_ReadCardSerial(self):
        c = self._card()
        if c is None:
            return False
        self.uid.uidByte = c + [0] * (10 - len(c))
        self.uid.size = len(c)
        self.uid.sak = 8
        return True

    def _skip(self, *a, **kw):
        pass

    PCD_Reset = PCD_AntennaOn = PCD_AntennaOff = ShowReaderDetails = PICC_HaltA = PCD_StopCrypto1 = _skip
