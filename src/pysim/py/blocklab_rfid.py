# 블록랩 RFID 도우미 (보드에 올리는 public/lib/blocklab_rfid.py 와 같은 함수)


def card_present(reader):
    return reader.PICC_IsNewCardPresent() and reader.PICC_ReadCardSerial()


def card_uid(reader):
    return reader.uid.uidByte[0:reader.uid.size]
